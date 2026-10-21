import { describe, expect, it } from "vitest";

import {
  activityModule,
  cohortWhere,
  firstActivities,
  memberActivities,
  needsExerciseSlugs,
  percentOf,
  subscriptionMembers,
  summarizeFunnel,
  type FunnelActivity,
  type FunnelModule,
} from "./member-funnel";

const at = (iso: string) => new Date(iso);
const workout = (id: string, iso: string, inProgram = false): FunnelActivity => ({
  kind: "workout",
  userId: "u1",
  at: at(iso),
  workoutId: id,
  inProgram,
});

describe("cohortWhere", () => {
  it("takes the accounts created since the start, members with no role included, never the admins", () => {
    const start = at("2026-09-28T00:00:00Z");
    expect(cohortWhere(start)).toEqual({ createdAt: { gte: start }, OR: [{ role: null }, { role: { not: "admin" } }] });
  });
});

describe("module of an activity", () => {
  it("tells HIIT and rounds by their id, runs and programs by their kind", () => {
    expect(activityModule(workout("hiit-1729500000000", "2026-10-01T10:00:00Z"))).toBe("hiit");
    expect(activityModule(workout("local-1729500000000", "2026-10-01T10:00:00Z"))).toBe("rounds");
    expect(activityModule({ kind: "run", userId: "u1", at: at("2026-10-01T10:00:00Z") })).toBe("running");
    expect(activityModule({ kind: "program", userId: "u1", at: at("2026-10-01T10:00:00Z") })).toBe("program");
    // A program session's workout is the program's, whatever its exercises
    expect(activityModule(workout("1729500000000", "2026-10-01T10:00:00Z", true), ["sf-pilates-hundred"])).toBe("program");
  });

  it("tells Pilates and rounds apart from the builder by the exercises", () => {
    const builder = workout("1729500000000", "2026-10-01T10:00:00Z");
    expect(activityModule(builder, ["sf-pilates-hundred", "sf-pilates-swan"])).toBe("pilates");
    expect(activityModule(builder, ["sf-heavy-bag-punches"])).toBe("rounds");
    expect(activityModule(builder, ["sf-shadow-boxing"])).toBe("rounds");
    expect(activityModule(builder, ["sf-pilates-hundred", "pushups"])).toBe("builder");
    expect(activityModule(builder, ["sf-shadow-boxing", "squat"])).toBe("builder");
    expect(activityModule(builder, [null])).toBe("builder");
    expect(activityModule(builder, [])).toBe("builder");
  });

  it("only asks for the exercises of a workout that may be Pilates or rounds", () => {
    expect(needsExerciseSlugs(workout("1729500000000", "2026-10-01T10:00:00Z"))).toBe(true);
    expect(needsExerciseSlugs(workout("clx8abc", "2026-10-01T10:00:00Z"))).toBe(true);
    expect(needsExerciseSlugs(workout("hiit-1", "2026-10-01T10:00:00Z"))).toBe(false);
    expect(needsExerciseSlugs(workout("local-1", "2026-10-01T10:00:00Z"))).toBe(false);
    expect(needsExerciseSlugs(workout("1729500000000", "2026-10-01T10:00:00Z", true))).toBe(false);
    expect(needsExerciseSlugs({ kind: "run", userId: "u1", at: at("2026-10-01T10:00:00Z") })).toBe(false);
  });
});

describe("memberActivities", () => {
  it("counts a program session done with an uploaded workout once, as that workout", () => {
    const activities = memberActivities({
      workouts: [{ id: "w1", userId: "u1", endedAt: at("2026-10-01T10:00:00Z"), inProgram: true }],
      runs: [{ userId: "u2", at: at("2026-10-02T10:00:00Z") }],
      programSessions: [
        { userId: "u1", completedAt: at("2026-10-01T10:00:05Z"), workoutSessionId: "w1" },
        // Its workout is not on the server (not uploaded yet): the session counts alone
        { userId: "u1", completedAt: at("2026-10-03T10:00:00Z"), workoutSessionId: "w-missing" },
        { userId: "u3", completedAt: at("2026-10-04T10:00:00Z"), workoutSessionId: null },
      ],
    });
    expect(activities.map((activity) => `${activity.kind}:${activity.userId}`)).toEqual(["workout:u1", "run:u2", "program:u1", "program:u3"]);
  });

  it("counts a program session and its workout uploaded after the completion once, as a program dated at the earlier", () => {
    const activities = memberActivities({
      workouts: [
        // The session's workout, saved on the server after the completion: linked to nothing
        { id: "1729500000000", userId: "u1", endedAt: at("2026-10-01T09:59:50Z"), inProgram: false },
        { id: "1729600000000", userId: "u1", endedAt: at("2026-10-02T18:00:00Z"), inProgram: false },
      ],
      runs: [],
      programSessions: [{ userId: "u1", completedAt: at("2026-10-01T10:00:00Z"), workoutSessionId: null }],
    });
    expect(activities).toEqual([
      { kind: "workout", userId: "u1", at: at("2026-10-02T18:00:00Z"), workoutId: "1729600000000", inProgram: false },
      { kind: "program", userId: "u1", at: at("2026-10-01T09:59:50Z") },
    ]);
    // One activity on Oct 1, as a program; the next day's workout is the return
    const first = firstActivities(activities).get("u1");
    expect(first?.first.kind).toBe("program");
    expect(first && activityModule(first.first)).toBe("program");
  });

  it("merges within 10 minutes either side, the same member only, each workout once, never a linked one", () => {
    const activities = memberActivities({
      workouts: [
        { id: "late", userId: "u1", endedAt: at("2026-10-01T10:10:00Z"), inProgram: false },
        { id: "too-early", userId: "u1", endedAt: at("2026-10-03T09:49:59Z"), inProgram: false },
        { id: "other-member", userId: "u2", endedAt: at("2026-10-04T10:00:00Z"), inProgram: false },
        // Already a program session's workout: never the workout of another session
        { id: "linked", userId: "u1", endedAt: at("2026-10-05T10:00:00Z"), inProgram: true },
      ],
      runs: [],
      programSessions: [
        { userId: "u1", completedAt: at("2026-10-01T10:00:00Z"), workoutSessionId: null },
        // A second session in the same window: the workout is already taken
        { userId: "u1", completedAt: at("2026-10-01T10:05:00Z"), workoutSessionId: null },
        { userId: "u1", completedAt: at("2026-10-03T10:00:00Z"), workoutSessionId: null },
        { userId: "u1", completedAt: at("2026-10-04T10:00:00Z"), workoutSessionId: null },
        { userId: "u1", completedAt: at("2026-10-05T10:00:00Z"), workoutSessionId: "linked" },
        { userId: "u1", completedAt: at("2026-10-05T10:02:00Z"), workoutSessionId: null },
      ],
    });
    expect(activities.map((activity) => `${activity.kind}:${activity.userId}@${activity.at.toISOString()}`)).toEqual([
      "workout:u1@2026-10-03T09:49:59.000Z",
      "workout:u2@2026-10-04T10:00:00.000Z",
      "workout:u1@2026-10-05T10:00:00.000Z",
      "program:u1@2026-10-01T10:00:00.000Z",
      "program:u1@2026-10-01T10:05:00.000Z",
      "program:u1@2026-10-03T10:00:00.000Z",
      "program:u1@2026-10-04T10:00:00.000Z",
      "program:u1@2026-10-05T10:02:00.000Z",
    ]);
  });
});

describe("firstActivities", () => {
  it("keeps each member's first activity, whatever the order of the rows", () => {
    const firsts = firstActivities([
      workout("hiit-2", "2026-10-05T10:00:00Z"),
      { kind: "run", userId: "u1", at: at("2026-10-02T10:00:00Z") },
      { kind: "program", userId: "u2", at: at("2026-10-03T10:00:00Z") },
    ]);
    expect(firsts.get("u1")?.first.kind).toBe("run");
    expect(firsts.get("u2")?.first.kind).toBe("program");
    expect(firsts.has("u3")).toBe(false);
  });

  it("calls a second activity within 7 days after the first one a return, the same day included", () => {
    const first = workout("w1", "2026-10-01T10:00:00Z");
    expect(firstActivities([first, workout("w2", "2026-10-01T18:00:00Z")]).get("u1")?.returned).toBe(true);
    expect(firstActivities([first, workout("w2", "2026-10-08T10:00:00Z")]).get("u1")?.returned).toBe(true);
    expect(firstActivities([first, workout("w2", "2026-10-08T10:00:01Z")]).get("u1")?.returned).toBe(false);
    expect(firstActivities([first]).get("u1")?.returned).toBe(false);
  });
});

describe("subscriptionMembers", () => {
  it("separates a trial (current or past) from a subscription paid today", () => {
    const { trial, paying } = subscriptionMembers([
      { userId: "trialing", status: "trialing", trialEnd: at("2026-10-28T00:00:00Z") },
      { userId: "converted", status: "active", trialEnd: at("2026-10-10T00:00:00Z") },
      { userId: "direct", status: "active", trialEnd: null },
      { userId: "retrying", status: "past_due", trialEnd: null },
      { userId: "gone", status: "canceled", trialEnd: at("2026-10-05T00:00:00Z") },
      { userId: "never", status: "incomplete", trialEnd: null },
    ]);
    expect([...trial].sort()).toEqual(["converted", "gone", "trialing"]);
    expect([...paying].sort()).toEqual(["converted", "direct", "retrying"]);
  });
});

describe("summary", () => {
  it("gives shares of the cohort with one decimal, none without anyone", () => {
    expect(percentOf(1, 3)).toBe(33.3);
    expect(percentOf(2, 3)).toBe(66.7);
    expect(percentOf(0, 0)).toBeNull();
  });

  it("counts the cohort only, step by step and by module of the first activity", () => {
    const members = [
      { id: "a", emailVerified: true, profileComplete: true },
      { id: "b", emailVerified: true, profileComplete: false },
      { id: "c", emailVerified: false, profileComplete: false },
      { id: "d", emailVerified: true, profileComplete: true },
    ];
    const firsts = new Map<string, { module: FunnelModule; returned: boolean }>([
      ["a", { module: "hiit", returned: true }],
      ["b", { module: "hiit", returned: false }],
      ["d", { module: "running", returned: true }],
      // Not in the cohort (an admin, an older account): never counted
      ["z", { module: "pilates", returned: true }],
    ]);
    const summary = summarizeFunnel({
      members,
      firsts,
      trial: new Set(["a", "d", "z"]),
      paying: new Set(["a"]),
      coachAi: new Set(["b"]),
      chefAi: new Set<string>(),
    });

    expect(summary.total).toBe(4);
    expect(summary.steps.signups).toEqual({ count: 4, percent: 100 });
    expect(summary.steps.verified).toEqual({ count: 3, percent: 75 });
    expect(summary.steps.profile).toEqual({ count: 2, percent: 50 });
    expect(summary.steps.activity).toEqual({ count: 3, percent: 75 });
    expect(summary.steps.returned).toEqual({ count: 2, percent: 50 });
    expect(summary.steps.trial).toEqual({ count: 2, percent: 50 });
    expect(summary.steps.paying).toEqual({ count: 1, percent: 25 });
    expect(summary.coachAi).toEqual({ count: 1, percent: 25 });
    expect(summary.chefAi).toEqual({ count: 0, percent: 0 });

    const byModule = Object.fromEntries(summary.modules.map((row) => [row.module, row]));
    expect(byModule.hiit).toEqual({ module: "hiit", first: { count: 2, percent: 50 }, returned: { count: 1, percent: 50 } });
    expect(byModule.running).toEqual({ module: "running", first: { count: 1, percent: 25 }, returned: { count: 1, percent: 100 } });
    expect(byModule.pilates).toEqual({ module: "pilates", first: { count: 0, percent: 0 }, returned: { count: 0, percent: null } });
    expect(summary.modules.map((row) => row.module)).toEqual(["builder", "pilates", "hiit", "rounds", "running", "program"]);
  });

  it("shows no shares for an empty period", () => {
    const summary = summarizeFunnel({
      members: [],
      firsts: new Map(),
      trial: new Set(),
      paying: new Set(),
      coachAi: new Set(),
      chefAi: new Set(),
    });
    expect(summary.steps.signups).toEqual({ count: 0, percent: null });
    expect(summary.modules.every((row) => row.first.percent === null)).toBe(true);
  });
});
