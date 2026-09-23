import { describe, expect, it } from "vitest";

import { announcementsToMake, expandPlan, intervalProgress, isValidIntervalPlan } from "./intervals";

import type { IntervalPlan } from "./types";
import type { IntervalPhase, IntervalTimelinePoint } from "./intervals";

const PYRAMID: IntervalPlan = {
  warmup: { type: "time", ms: 10 * 60_000 },
  work: { type: "distance", meters: 400 },
  recovery: { type: "time", ms: 90_000 },
  repeats: 6,
  cooldown: { type: "time", ms: 5 * 60_000 },
};

const TIME_ONLY: IntervalPlan = {
  warmup: null,
  work: { type: "time", ms: 60_000 },
  recovery: { type: "time", ms: 30_000 },
  repeats: 4,
  cooldown: null,
};

/** Speed per phase kind (m/s) of a runner who follows the plan exactly. */
const SPEEDS = { warmup: 2.5, work: 4, recovery: 1.5, cooldown: 2 } as const;

/**
 * Timeline sampled every second of active time for a runner following `phases`, with the analytic boundaries.
 * With these speeds every boundary falls on a whole second.
 */
function followPlan(phases: IntervalPhase[], extraMs = 0) {
  const boundaries: Array<{ activeMs: number; distanceM: number }> = [];
  const pieces: Array<{ from: number; to: number; speed: number; d0: number }> = [];
  let t = 0;
  let d = 0;
  for (const phase of phases) {
    const speed = SPEEDS[phase.kind];
    const duration = phase.target.type === "time" ? phase.target.ms : (phase.target.meters / speed) * 1000;
    pieces.push({ from: t, to: t + duration, speed, d0: d });
    t += duration;
    d += (speed * duration) / 1000;
    boundaries.push({ activeMs: t, distanceM: d });
  }
  pieces.push({ from: t, to: t + extraMs, speed: 2, d0: d });
  const end = t + extraMs;
  const distanceAt = (ms: number) => {
    const piece = pieces.find((p) => ms <= p.to) ?? pieces[pieces.length - 1];
    return piece.d0 + (piece.speed * (Math.min(ms, piece.to) - piece.from)) / 1000;
  };
  const timeline: IntervalTimelinePoint[] = [];
  for (let ms = 1000; ms <= end; ms += 1000) timeline.push({ activeMs: ms, distanceM: distanceAt(ms), segment: 0 });
  return { timeline, boundaries, distanceAt, end };
}

const upTo = (timeline: IntervalTimelinePoint[], activeMs: number) => timeline.filter((p) => p.activeMs <= activeMs);

describe("expandPlan", () => {
  it("expands warm-up, repeats and cool-down, without a recovery after the last repeat", () => {
    const phases = expandPlan(PYRAMID);
    expect(phases.map((p) => p.kind)).toEqual([
      "warmup",
      "work",
      "recovery",
      "work",
      "recovery",
      "work",
      "recovery",
      "work",
      "recovery",
      "work",
      "recovery",
      "work",
      "cooldown",
    ]);
    expect(phases.map((p) => p.index)).toEqual(phases.map((_, i) => i));
    expect(phases.map((p) => p.repeat)).toEqual([null, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, null]);
  });

  it("handles plans without warm-up and cool-down, and a single repeat", () => {
    expect(expandPlan(TIME_ONLY).map((p) => p.kind)).toEqual(["work", "recovery", "work", "recovery", "work", "recovery", "work"]);
    expect(expandPlan({ ...TIME_ONLY, repeats: 1 }).map((p) => p.kind)).toEqual(["work"]);
  });

  it("leaves out invalid phases and validates plans", () => {
    expect(expandPlan({ ...TIME_ONLY, repeats: 0 })).toEqual([]);
    expect(expandPlan({ ...TIME_ONLY, repeats: Number.NaN })).toEqual([]);
    expect(expandPlan({ ...PYRAMID, warmup: { type: "time", ms: 0 } })[0].kind).toBe("work");
    expect(isValidIntervalPlan(PYRAMID)).toBe(true);
    expect(isValidIntervalPlan({ ...PYRAMID, repeats: 2.5 })).toBe(false);
    expect(isValidIntervalPlan({ ...PYRAMID, work: { type: "distance", meters: -400 } })).toBe(false);
  });
});

describe("intervalProgress", () => {
  const phases = expandPlan(PYRAMID);
  const run = followPlan(phases, 60_000);

  it("follows 10' warm-up, 6 x (400 m / 1'30) and 5' cool-down on the real timeline", () => {
    // Every analytic boundary opens the next phase with nothing elapsed
    run.boundaries.slice(0, -1).forEach((boundary, i) => {
      const progress = intervalProgress(phases, upTo(run.timeline, boundary.activeMs), boundary);
      expect(progress.phaseIndex).toBe(i + 1);
      expect(progress.phaseElapsedMs).toBeCloseTo(0, 6);
      expect(progress.phaseDistanceM).toBeCloseTo(0, 6);
    });

    // Middle of the first recovery: warm-up 600 s, first 400 m at 4 m/s in 100 s, then 45 s of recovery
    const now = { activeMs: 745_000, distanceM: run.distanceAt(745_000) };
    const progress = intervalProgress(phases, upTo(run.timeline, now.activeMs), now);
    expect(progress.phaseIndex).toBe(2);
    expect(progress.phase?.kind).toBe("recovery");
    expect(progress.phase?.repeat).toBe(1);
    expect(progress.phaseElapsedMs).toBeCloseTo(45_000, 6);
    expect(progress.phaseDistanceM).toBeCloseTo(67.5, 6);
    expect(progress.remainingMs).toBeCloseTo(45_000, 6);
    expect(progress.remainingM).toBeNull();
    expect(progress.done).toBe(false);

    // Inside the fourth work phase: 150 m run
    const w4 = run.boundaries[6];
    const inW4 = { activeMs: w4.activeMs + 37_500, distanceM: run.distanceAt(w4.activeMs + 37_500) };
    const p4 = intervalProgress(phases, upTo(run.timeline, inW4.activeMs), inW4);
    expect(p4.phase?.kind).toBe("work");
    expect(p4.phase?.repeat).toBe(4);
    expect(p4.remainingM).toBeCloseTo(250, 6);
    expect(p4.remainingMs).toBeNull();
  });

  it("is done after the cool-down and reports the time since the end of the plan", () => {
    const end = { activeMs: run.end, distanceM: run.distanceAt(run.end) };
    const progress = intervalProgress(phases, run.timeline, end);
    expect(progress.done).toBe(true);
    expect(progress.phaseIndex).toBe(phases.length);
    expect(progress.phase).toBeNull();
    expect(progress.phaseElapsedMs).toBeCloseTo(60_000, 6);
  });

  it("runs a time-only plan without any GPS distance", () => {
    const timePhases = expandPlan(TIME_ONLY);
    const at100 = intervalProgress(timePhases, [], { activeMs: 100_000, distanceM: 0 });
    expect(at100.phaseIndex).toBe(2);
    expect(at100.phaseElapsedMs).toBe(10_000);
    expect(at100.remainingMs).toBe(50_000);
    const at360 = intervalProgress(timePhases, [], { activeMs: 360_000, distanceM: 0 });
    expect(at360.done).toBe(true);
    expect(at360.phaseElapsedMs).toBe(30_000);
  });

  it("never ends a distance phase without distance, but follows forced changes", () => {
    const distancePhases = expandPlan({ warmup: null, work: { type: "distance", meters: 400 }, recovery: { type: "time", ms: 60_000 }, repeats: 2, cooldown: null });
    const stuck = intervalProgress(distancePhases, [], { activeMs: 900_000, distanceM: 0 });
    expect(stuck.phaseIndex).toBe(0);
    expect(stuck.remainingM).toBe(400);
    expect(stuck.phaseElapsedMs).toBe(900_000);

    // "Phase suivante" at 120 s: the recovery starts there and lasts 60 s of active time
    const forced = [{ activeMs: 120_000, distanceM: 0 }];
    const inRecovery = intervalProgress(distancePhases, [], { activeMs: 150_000, distanceM: 0 }, forced);
    expect(inRecovery.phaseIndex).toBe(1);
    expect(inRecovery.phaseElapsedMs).toBe(30_000);
    const next = intervalProgress(distancePhases, [], { activeMs: 181_000, distanceM: 0 }, forced);
    expect(next.phaseIndex).toBe(2);
    expect(next.phaseElapsedMs).toBe(1_000);
  });

  it("applies a forced change with a target phase only once (no double skip)", () => {
    const timePhases = expandPlan(TIME_ONLY);
    // The work phase ends by itself at 60 s; a tap recorded at the same moment for phase 1 changes nothing
    const tap = [{ activeMs: 60_000, distanceM: 0, phaseIndex: 1 }];
    expect(intervalProgress(timePhases, [], { activeMs: 70_000, distanceM: 0 }, tap).phaseIndex).toBe(1);
    // Without a target, the same tap ends the phase in progress (the recovery that just started)
    const blind = [{ activeMs: 60_000, distanceM: 0 }];
    expect(intervalProgress(timePhases, [], { activeMs: 70_000, distanceM: 0 }, blind).phaseIndex).toBe(2);
    // A duplicated tap for the same target is applied once
    const twice = [
      { activeMs: 20_000, distanceM: 0, phaseIndex: 1 },
      { activeMs: 20_500, distanceM: 0, phaseIndex: 1 },
    ];
    const progress = intervalProgress(timePhases, [], { activeMs: 30_000, distanceM: 0 }, twice);
    expect(progress.phaseIndex).toBe(1);
    expect(progress.phaseElapsedMs).toBe(10_000);
    // Changes after `now` are ignored
    expect(intervalProgress(timePhases, [], { activeMs: 10_000, distanceM: 0 }, twice).phaseIndex).toBe(0);
  });

  it("interpolates a distance boundary between the points where the distance was committed", () => {
    // 3 m/s, distance committed every 3 s (hysteresis): 400 m is reached at 133.333 s
    const timeline: IntervalTimelinePoint[] = [];
    for (let s = 1; s <= 200; s++) timeline.push({ activeMs: s * 1000, distanceM: Math.floor(s / 3) * 9, segment: 0 });
    const phases2 = expandPlan({ warmup: null, work: { type: "distance", meters: 400 }, recovery: { type: "time", ms: 60_000 }, repeats: 2, cooldown: null });
    const now = { activeMs: 150_000, distanceM: timeline[149].distanceM };
    const progress = intervalProgress(phases2, upTo(timeline, now.activeMs), now);
    expect(progress.phaseIndex).toBe(1);
    expect(progress.phaseElapsedMs).toBeCloseTo(150_000 - 400_000 / 3, 6);
  });

  it("never interpolates distance across a segment break", () => {
    // Segment 0 ends at 100 s with 300 m; after a gap, segment 1 starts at 160 s and commits 9 m every 3 s
    const timeline: IntervalTimelinePoint[] = [];
    for (let s = 1; s <= 100; s++) timeline.push({ activeMs: s * 1000, distanceM: s * 3, segment: 0 });
    for (let s = 160; s <= 200; s++) timeline.push({ activeMs: s * 1000, distanceM: 300 + Math.floor((s - 160) / 3) * 9, segment: 1 });
    const phases2 = expandPlan({ warmup: null, work: { type: "distance", meters: 305 }, recovery: { type: "time", ms: 60_000 }, repeats: 2, cooldown: null });
    const now = { activeMs: 200_000, distanceM: timeline[timeline.length - 1].distanceM };
    const progress = intervalProgress(phases2, timeline, now);
    expect(progress.phaseIndex).toBe(1);
    // 305 m is reached 5/9 of the way between 160 s and 163 s, not somewhere inside the gap
    expect(progress.phaseElapsedMs).toBeCloseTo(200_000 - (160_000 + (5 / 9) * 3000), 6);
  });

  it("ignores invalid values instead of producing NaN", () => {
    const progress = intervalProgress(phases, [{ activeMs: Number.NaN, distanceM: 5 }], { activeMs: Number.NaN, distanceM: -3 });
    expect(progress.phaseIndex).toBe(0);
    expect(progress.phaseElapsedMs).toBe(0);
    expect(progress.remainingMs).toBe(600_000);
    expect(intervalProgress([], [], { activeMs: 1000, distanceM: 0 }).done).toBe(true);
  });
});

describe("announcementsToMake", () => {
  const phases = expandPlan(PYRAMID);
  const timePhases = expandPlan(TIME_ONLY);

  it("announces the first phase and each change once", () => {
    const start = intervalProgress(timePhases, [], { activeMs: 0, distanceM: 0 });
    expect(announcementsToMake(null, start)).toEqual([{ kind: "phase", phaseIndex: 0, phase: timePhases[0], skipped: 0 }]);
    expect(announcementsToMake(0, start)).toEqual([]);
    const recovery = intervalProgress(timePhases, [], { activeMs: 61_000, distanceM: 0 });
    expect(announcementsToMake(0, recovery)).toEqual([{ kind: "phase", phaseIndex: 1, phase: timePhases[1], skipped: 0 }]);
  });

  it("makes one announcement after a suspension that jumped over 3 phases", () => {
    // Last announced: first work phase (index 1). The page slept until the middle of the third work phase (index 5).
    const run = followPlan(phases);
    const wakeUp = run.boundaries[4].activeMs + 10_000;
    const now = { activeMs: wakeUp, distanceM: run.distanceAt(wakeUp) };
    const progress = intervalProgress(phases, upTo(run.timeline, wakeUp), now);
    expect(progress.phaseIndex).toBe(5);
    const announcements = announcementsToMake(1, progress);
    expect(announcements).toHaveLength(1);
    expect(announcements[0]).toEqual({ kind: "phase", phaseIndex: 5, phase: phases[5], skipped: 3 });
  });

  it("announces the end of the plan once", () => {
    const done = intervalProgress(timePhases, [], { activeMs: 400_000, distanceM: 0 });
    expect(announcementsToMake(4, done)).toEqual([{ kind: "done", skipped: 2 }]);
    expect(announcementsToMake(done.phaseIndex, done)).toEqual([]);
  });
});
