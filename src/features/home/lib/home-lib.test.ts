import { describe, expect, it } from "vitest";

import { computeWeekProgress, WEEKLY_GOAL } from "./week-progress";
import { DAILY_CHALLENGES, dailyChallenge } from "./daily-challenge";

import type { WorkoutSession } from "@/shared/lib/workout-session/types/workout-session";

/** Local time, so the tests read like a calendar whatever the machine's time zone. */
const at = (day: number, hour: number, minute = 0) => new Date(2026, 8, day, hour, minute);

const session = (id: string, start: Date, minutes: number | null, extra: Partial<WorkoutSession> = {}): WorkoutSession => ({
  id,
  userId: "local",
  status: "completed",
  startedAt: start.toISOString(),
  endedAt: minutes === null ? undefined : new Date(start.getTime() + minutes * 60_000).toISOString(),
  exercises: [],
  muscles: [],
  ...extra,
});

// Thursday 24 September 2026, 18:00
const NOW = at(24, 18);

describe("computeWeekProgress", () => {
  it("counts the finished sessions, minutes and days of the current week (Monday first)", () => {
    const progress = computeWeekProgress(
      [
        session("mon", at(21, 7), 30),
        session("wed", at(23, 20), 20, { duration: 900 }),
        session("thu", at(24, 12), 45),
        session("last-week", at(20, 10), 60),
        session("unfinished", at(24, 9), null),
      ],
      NOW,
    );
    expect(progress.sessions).toBe(3);
    expect(progress.minutes).toBe(30 + 15 + 45);
    expect(progress.activeDays).toEqual([true, false, true, true, false, false, false]);
    expect(progress.goalRatio).toBe(Math.min(1, 3 / WEEKLY_GOAL));
  });

  it("counts the day streak up to today, or up to yesterday while today has no session yet", () => {
    const days = [20, 21, 22, 23].map((day) => session(`d${day}`, at(day, 19), 20));
    expect(computeWeekProgress(days, NOW).dayStreak).toBe(4);
    expect(computeWeekProgress([...days, session("today", at(24, 8), 20)], NOW).dayStreak).toBe(5);
    // A day without a session breaks it
    expect(computeWeekProgress([session("a", at(21, 9), 20), session("b", at(23, 9), 20)], NOW).dayStreak).toBe(1);
    expect(computeWeekProgress([], NOW)).toEqual({ sessions: 0, minutes: 0, activeDays: Array(7).fill(false), dayStreak: 0, goalRatio: 0 });
  });

  it("ignores broken dates and future sessions, and caps an absurd duration", () => {
    const progress = computeWeekProgress(
      [session("broken", at(22, 9), 20, { startedAt: "not a date" }), session("future", at(26, 9), 20), session("forgotten", at(22, 9), 3000)],
      NOW,
    );
    expect(progress.sessions).toBe(1);
    expect(progress.minutes).toBe(240);
  });
});

describe("dailyChallenge", () => {
  it("is the same all day for everybody, changes the next day and cycles through every challenge", () => {
    const day = Date.UTC(2026, 8, 24);
    expect(dailyChallenge(new Date(day + 1000), "fr").key).toBe(dailyChallenge(new Date(day + 86_000_000), "fr").key);
    const week = Array.from({ length: DAILY_CHALLENGES.length }, (_, i) => dailyChallenge(new Date(day + i * 86_400_000), "fr").key);
    expect(new Set(week).size).toBe(DAILY_CHALLENGES.length);
  });

  it("links to the page in the visitor's language", () => {
    const challenge = dailyChallenge(new Date(Date.UTC(2026, 8, 24)), "ar");
    expect(challenge.localizedHref).toBe(`/ar${challenge.href}`);
  });
});
