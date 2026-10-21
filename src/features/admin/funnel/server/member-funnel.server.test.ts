import { beforeEach, describe, expect, it, vi } from "vitest";

import { getMemberFunnel, getUsageTotals } from "./member-funnel.server";

const mocks = vi.hoisted(() => {
  const many = () => vi.fn(async (): Promise<unknown[]> => []);
  return {
    user: { findMany: many() },
    workoutSession: { findMany: many() },
    workoutSessionExercise: { findMany: many() },
    runSession: { findMany: many() },
    userSessionProgress: { findMany: many() },
    stripeSubscription: { findMany: many() },
    storeSubscription: { findMany: many() },
    aiConversation: { findMany: many() },
    fridgeUsage: { findMany: many() },
    aiUsageDay: { findMany: many() },
    usageCounter: { groupBy: vi.fn() },
  };
});

vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks }));

const start = new Date("2026-09-28T00:00:00Z");
const at = (iso: string) => new Date(iso);

beforeEach(() => {
  for (const table of Object.values(mocks)) for (const fn of Object.values(table)) fn.mockReset().mockResolvedValue([]);
});

describe("getMemberFunnel", () => {
  it("counts the cohort from a few columns, and reads exercises only for the first workouts that need them", async () => {
    mocks.user.findMany.mockResolvedValue([
      { id: "a", emailVerified: true, onboardingPreferences: { fitnessLevel: "beginner", goal: "lose_weight", disciplines: ["fitness"] } },
      { id: "b", emailVerified: false, onboardingPreferences: { accountType: "individual" } },
      { id: "c", emailVerified: true, onboardingPreferences: null },
    ]);
    mocks.workoutSession.findMany.mockResolvedValue([
      { id: "1729500000000", userId: "a", endedAt: at("2026-10-01T10:00:00Z"), userSessionProgress: null },
      { id: "hiit-1729600000000", userId: "a", endedAt: at("2026-10-03T10:00:00Z"), userSessionProgress: null },
      { id: "local-1729700000000", userId: "b", endedAt: at("2026-10-02T10:00:00Z"), userSessionProgress: null },
    ]);
    mocks.workoutSessionExercise.findMany.mockResolvedValue([
      { workoutSessionId: "1729500000000", exercise: { slugEn: "sf-pilates-hundred" } },
      { workoutSessionId: "1729500000000", exercise: { slugEn: "sf-pilates-swan" } },
    ]);
    mocks.runSession.findMany.mockResolvedValue([{ userId: "c", startedAt: at("2026-10-05T07:00:00Z"), endedAt: null }]);
    mocks.stripeSubscription.findMany.mockResolvedValue([{ userId: "a", status: "active", trialEnd: at("2026-10-05T00:00:00Z") }]);
    mocks.storeSubscription.findMany.mockResolvedValue([{ userId: "c", status: "trialing", trialEnd: at("2026-10-30T00:00:00Z") }]);
    mocks.aiConversation.findMany.mockResolvedValue([{ userId: "b" }]);
    mocks.aiUsageDay.findMany.mockResolvedValue([{ userId: "a" }]);

    const summary = await getMemberFunnel(start);

    expect(summary.total).toBe(3);
    expect(summary.steps.verified.count).toBe(2);
    expect(summary.steps.profile.count).toBe(1);
    expect(summary.steps.activity.count).toBe(3);
    expect(summary.steps.returned.count).toBe(1);
    expect(summary.steps.trial.count).toBe(2);
    expect(summary.steps.paying.count).toBe(1);
    expect(summary.coachAi.count).toBe(1);
    expect(summary.chefAi.count).toBe(1);
    const firsts = Object.fromEntries(summary.modules.map((row) => [row.module, row.first.count]));
    expect(firsts).toMatchObject({ pilates: 1, rounds: 1, running: 1, builder: 0, hiit: 0 });

    // Only the first workout of "a" could be Pilates or rounds
    expect(mocks.workoutSessionExercise.findMany).toHaveBeenCalledTimes(1);
    expect(mocks.workoutSessionExercise.findMany.mock.calls[0]).toMatchObject([{ where: { workoutSessionId: { in: ["1729500000000"] } } }]);
    // Never the store's test purchases, and only the columns the counts need
    expect(mocks.storeSubscription.findMany.mock.calls[0]).toMatchObject([
      { where: { userId: { in: ["a", "b", "c"] }, sandbox: false }, select: { userId: true, status: true, trialEnd: true } },
    ]);
    expect(mocks.user.findMany.mock.calls[0]).toMatchObject([{ select: { id: true, emailVerified: true, onboardingPreferences: true } }]);
  });

  it("asks by batches of ids for a large cohort", async () => {
    const cohort = Array.from({ length: 12_000 }, (_, i) => ({ id: `u${i}`, emailVerified: false, onboardingPreferences: null }));
    mocks.user.findMany.mockResolvedValue(cohort);
    const summary = await getMemberFunnel(start);
    expect(summary.total).toBe(12_000);
    expect(mocks.workoutSession.findMany).toHaveBeenCalledTimes(3);
    const sizes = mocks.workoutSession.findMany.mock.calls.map(
      (call) => ((call as unknown[])[0] as { where: { userId: { in: string[] } } }).where.userId.in.length,
    );
    expect(sizes).toEqual([5000, 5000, 2000]);
    // No first workout: no exercise read
    expect(mocks.workoutSessionExercise.findMany).not.toHaveBeenCalled();
  });

  it("keeps every row of a batch, however many it returns", async () => {
    mocks.user.findMany.mockResolvedValue([{ id: "a", emailVerified: true, onboardingPreferences: null }]);
    // Far more rows than push(...rows) takes as arguments
    const workouts = Array.from({ length: 200_000 }, (_, i) => ({
      id: `hiit-${1729500000000 + i}`,
      userId: "a",
      endedAt: new Date(Date.UTC(2026, 9, 1) + i * 1000),
      userSessionProgress: null,
    }));
    mocks.workoutSession.findMany.mockResolvedValue(workouts);
    const summary = await getMemberFunnel(start);
    expect(summary.steps.activity.count).toBe(1);
    expect(summary.steps.returned.count).toBe(1);
  });

  it("counts a program session whose workout was uploaded after the completion once, as a program", async () => {
    mocks.user.findMany.mockResolvedValue([{ id: "a", emailVerified: true, onboardingPreferences: null }]);
    // The workout is linked to no session (it came after the completion), the session has no workout
    mocks.workoutSession.findMany.mockResolvedValue([
      { id: "1729500000000", userId: "a", endedAt: at("2026-10-01T09:59:50Z"), userSessionProgress: null },
    ]);
    mocks.userSessionProgress.findMany.mockResolvedValue([
      { completedAt: at("2026-10-01T10:00:00Z"), workoutSessionId: null, enrollment: { userId: "a" } },
    ]);
    const summary = await getMemberFunnel(start);
    expect(summary.steps.activity.count).toBe(1);
    expect(summary.steps.returned.count).toBe(0);
    const firsts = Object.fromEntries(summary.modules.map((row) => [row.module, row.first.count]));
    expect(firsts).toMatchObject({ program: 1, builder: 0 });
    // A program's workout: its exercises are not needed
    expect(mocks.workoutSessionExercise.findMany).not.toHaveBeenCalled();
  });
});

describe("getUsageTotals", () => {
  it("sums the counters of the period by event and label, the largest first", async () => {
    mocks.usageCounter.groupBy.mockResolvedValue([
      { event: "visit", label: "direct", _sum: { count: 7 } },
      { event: "signup", label: "email", _sum: { count: null } },
    ]);
    expect(await getUsageTotals(start)).toEqual([
      { event: "visit", label: "direct", count: 7 },
      { event: "signup", label: "email", count: 0 },
    ]);
    expect(mocks.usageCounter.groupBy.mock.calls[0]).toMatchObject([
      { by: ["event", "label"], where: { day: { gte: start } }, _sum: { count: true }, orderBy: { _sum: { count: "desc" } } },
    ]);
  });

  it("is null while the table does not exist", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mocks.usageCounter.groupBy.mockRejectedValue(new Error("relation \"usage_counters\" does not exist"));
    expect(await getUsageTotals(start)).toBeNull();
    warn.mockRestore();
  });
});
