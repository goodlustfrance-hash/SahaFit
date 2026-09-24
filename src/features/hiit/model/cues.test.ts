import { describe, expect, it } from "vitest";

import { defaultSettings, sanitizeSettings } from "./settings";
import { pauseRun, rawPlanPosition, resumeRun, startRun, tickRun } from "./session";
import { compilePlan } from "./plan";
import { CUE_GRACE_MS, INITIAL_CUE_MARKER, cueSchedule, nextCues, silentMarker } from "./cues";

import type { CompiledPlan } from "./types";
import type { Cue, CueMarker } from "./cues";

// Tabata, 1 block, prepare 10 s: prepare [0, 10 s), work 1 [10, 30), rest 1 [30, 40), … work 8 [220, 240)
const PLAN = compilePlan(sanitizeSettings({ ...defaultSettings(), moves: ["burpee"] }));

const describeCue = (cue: Cue) =>
  cue.type === "phase"
    ? `phase:${cue.index}:${cue.interval.kind}@${cue.atMs}`
    : cue.type === "countdown"
      ? `countdown:${cue.index}:${cue.secondsLeft}@${cue.atMs}`
      : `finished@${cue.atMs}`;

/** Feeds nextCues with a sequence of plan positions, like the timer loop, and collects what fires. */
function play(plan: CompiledPlan, positions: number[], start = { planMs: 0, marker: INITIAL_CUE_MARKER as CueMarker }) {
  let prev = start;
  const fired: Cue[] = [];
  for (const planMs of positions) {
    const { cues, marker } = nextCues(plan, prev, planMs);
    fired.push(...cues);
    prev = { planMs, marker };
  }
  return { fired, prev };
}

const ticks = (from: number, to: number, step: number) => {
  const positions: number[] = [];
  for (let planMs = from; planMs <= to; planMs += step) positions.push(planMs);
  return positions;
};

describe("cueSchedule", () => {
  it("has a phase cue at every interval start, 3-2-1 before every end and the finish at the end", () => {
    const schedule = cueSchedule(PLAN);
    expect(schedule.slice(0, 6).map(describeCue)).toEqual([
      "phase:0:prepare@0",
      "countdown:0:3@7000",
      "countdown:0:2@8000",
      "countdown:0:1@9000",
      "phase:1:work@10000",
      "countdown:1:3@27000",
    ]);
    expect(schedule.filter((cue) => cue.type === "phase")).toHaveLength(16);
    expect(schedule.filter((cue) => cue.type === "countdown")).toHaveLength(48);
    expect(schedule[schedule.length - 1]).toEqual({ type: "finished", atMs: 240_000 });
    for (let i = 1; i < schedule.length; i++) expect(schedule[i].atMs).toBeGreaterThan(schedule[i - 1].atMs);
  });

  it("only places pips strictly inside short intervals", () => {
    const plan = compilePlan(
      sanitizeSettings({ ...defaultSettings(), format: "hiit", workS: 10, restS: 2, rounds: 2, prepareS: 0, moves: ["burpee"] }),
    );
    // Rest of 2 s: [10 s, 12 s) gets the "1" pip only
    const restCues = cueSchedule(plan).filter((cue) => cue.type === "countdown" && cue.index === 1);
    expect(restCues.map(describeCue)).toEqual(["countdown:1:1@11000"]);
    const oneSecondRest = compilePlan(
      sanitizeSettings({ ...defaultSettings(), format: "hiit", workS: 10, restS: 1, rounds: 2, prepareS: 0, moves: ["burpee"] }),
    );
    expect(cueSchedule(oneSecondRest).filter((cue) => cue.type === "countdown" && cue.index === 1)).toEqual([]);
  });

  it("is cached per plan object", () => {
    expect(cueSchedule(PLAN)).toBe(cueSchedule(PLAN));
  });
});

describe("nextCues", () => {
  it("fires every phase, 3-2-1 and the finish exactly once on normal 250 ms ticks", () => {
    const { fired } = play(PLAN, ticks(0, 240_000, 250));
    expect(fired.map(describeCue)).toEqual(cueSchedule(PLAN).map(describeCue));
  });

  it("fires everything exactly once with irregular ticks (jitter up to 900 ms)", () => {
    let seed = 7;
    const positions: number[] = [];
    for (let planMs = 0; planMs <= 240_000; ) {
      positions.push(planMs);
      seed = (seed * 16_807) % 2_147_483_647;
      planMs += 100 + (seed % 800);
    }
    positions.push(240_000);
    const { fired } = play(PLAN, positions);
    expect(fired.map(describeCue)).toEqual(cueSchedule(PLAN).map(describeCue));
  });

  it("fires no burst after a 2-minute jump (hidden page) landing mid-interval", () => {
    const { prev } = play(PLAN, ticks(0, 20_000, 250));
    // 20 s → 140 s: dozens of cues crossed, 140 s is 10 s into work 5 [130, 150): nothing is fresh
    const { cues, marker } = nextCues(PLAN, prev, 140_000);
    expect(cues).toEqual([]);
    // Everything crossed is marked done: the next normal ticks fire the next pips, once
    const after = play(PLAN, ticks(140_250, 150_000, 250), { planMs: 140_000, marker });
    expect(after.fired.map(describeCue)).toEqual([
      "countdown:9:3@147000",
      "countdown:9:2@148000",
      "countdown:9:1@149000",
      "phase:10:rest@150000",
    ]);
  });

  it("after a jump landing just after a boundary, fires only the fresh cues", () => {
    const { prev } = play(PLAN, ticks(0, 20_000, 250));
    // Work 5 started 600 ms ago: its phase cue fires, the "1" pip (1.6 s old) does not
    expect(nextCues(PLAN, prev, 130_600).cues.map(describeCue)).toEqual(["phase:9:work@130000"]);
    // 300 ms after the boundary the "1" pip is only 1.3 s old: both are still within the grace window
    expect(nextCues(PLAN, prev, 130_300).cues.map(describeCue)).toEqual(["countdown:8:1@129000", "phase:9:work@130000"]);
  });

  it("silences the last pips past the end when given the uncapped position", () => {
    const { prev } = play(PLAN, ticks(0, 238_500, 250));
    // Hidden for 2 minutes after the end: the finish is 120 s old
    expect(nextCues(PLAN, prev, 360_000).cues).toEqual([]);
    // Back 1 s after the end: the finish is fresh, the "1" pip (2 s old) is not
    expect(nextCues(PLAN, prev, 241_000).cues.map(describeCue)).toEqual(["finished@240000"]);
  });

  it("with silentMarker after a seek, fires the phase cue of the target interval only", () => {
    const { prev } = play(PLAN, ticks(0, 55_000, 250));
    // "previous" back to the start of work 1
    const marker = silentMarker(PLAN, 10_000);
    const { fired } = play(PLAN, ticks(10_000, 28_000, 250), { planMs: 10_000, marker });
    expect(fired.map(describeCue)).toEqual(["phase:1:work@10000", "countdown:1:3@27000", "countdown:1:2@28000"]);
    expect(prev.planMs).toBe(55_000);
  });

  it("resyncs silently when the position went back without a new marker", () => {
    const { prev } = play(PLAN, ticks(0, 55_000, 250));
    const { cues } = nextCues(PLAN, prev, 12_000);
    expect(cues).toEqual([]);
    const { cues: exact } = nextCues(PLAN, prev, 10_000);
    expect(exact.map(describeCue)).toEqual(["phase:1:work@10000"]);
  });

  it("marks everything before a recovered position as done", () => {
    // Recovered paused 5 s into work 1: nothing fires on resume, then the pips before the rest do
    const marker = silentMarker(PLAN, 15_000);
    const { fired } = play(PLAN, ticks(15_000, 30_000, 250), { planMs: 15_000, marker });
    expect(fired.map(describeCue)).toEqual([
      "countdown:1:3@27000",
      "countdown:1:2@28000",
      "countdown:1:1@29000",
      "phase:2:rest@30000",
    ]);
  });

  it("fires the first phase cue at the very start", () => {
    expect(nextCues(PLAN, { planMs: 0, marker: INITIAL_CUE_MARKER }, 0).cues.map(describeCue)).toEqual(["phase:0:prepare@0"]);
    // Also when the first tick comes late but within the grace window
    expect(nextCues(PLAN, { planMs: Number.NaN, marker: 0 }, 1_200).cues.map(describeCue)).toEqual(["phase:0:prepare@0"]);
    expect(nextCues(PLAN, { planMs: 0, marker: 0 }, CUE_GRACE_MS).cues).toEqual([]);
  });

  it("survives invalid inputs without firing a burst", () => {
    expect(nextCues(PLAN, { planMs: 0, marker: 0 }, Number.NaN)).toEqual({ cues: [], marker: 0 });
    expect(nextCues(PLAN, { planMs: 50_000, marker: -3 }, 50_100).cues).toEqual([]);
    expect(nextCues(PLAN, { planMs: 50_000, marker: 9_999 }, 50_100).cues).toEqual([]);
    expect(nextCues(PLAN, { planMs: 50_000, marker: 1.5 }, 50_100).cues).toEqual([]);
    // A marker ahead of the position (stale) resyncs instead of skipping cues forever
    const late = silentMarker(PLAN, 200_000);
    expect(nextCues(PLAN, { planMs: 26_900, marker: late }, 27_000).cues.map(describeCue)).toEqual(["countdown:1:3@27000"]);
    expect(silentMarker(PLAN, Number.NaN)).toBe(0);
  });

  it("does nothing for an empty plan", () => {
    const empty: CompiledPlan = { intervals: [], totalMs: 0, workMs: 0, plannedRounds: 0, blocks: 0 };
    expect(nextCues(empty, { planMs: 0, marker: 0 }, 0)).toEqual({ cues: [], marker: 0 });
  });
});

describe("timer loop (session + cues, as the controller runs them)", () => {
  it("fires each cue once, nothing stale after a hidden minute, and ends at the exact plan end", () => {
    const T0 = 1_700_000_000_000;
    let run = startRun(sanitizeSettings({ ...defaultSettings(), moves: ["burpee"] }), {}, T0, "x");
    let prev = { planMs: 0, marker: INITIAL_CUE_MARKER as CueMarker };
    const fired: string[] = [];
    const tick = (now: number) => {
      // Uncapped position BEFORE tickRun, so the cues past the end keep their real age
      const planMs = rawPlanPosition(run, now);
      const { cues, marker } = nextCues(PLAN, prev, planMs);
      fired.push(...cues.map(describeCue));
      prev = { planMs, marker };
      run = tickRun(run, PLAN, now);
    };
    // Visible for 60 s (250 ms ticks), paused 30 s, hidden for 65 s (no tick at all), then visible to the end
    for (let now = T0; now <= T0 + 60_000; now += 250) tick(now);
    run = pauseRun(run, T0 + 60_000, PLAN);
    run = resumeRun(run, T0 + 90_000, PLAN);
    for (let now = T0 + 155_000; now <= T0 + 280_000; now += 250) tick(now);

    expect(run.status).toBe("finished");
    // 240 s of plan + 30 s of pause
    expect(run.endedAt).toBe(T0 + 270_000);
    // Plan 60 s → 125 s was crossed while hidden: nothing from it fires when the page comes back (125 s is mid-rest 4)
    const hiddenCues = cueSchedule(PLAN)
      .filter((cue) => cue.atMs > 60_000 && cue.atMs <= 125_000)
      .map(describeCue);
    expect(hiddenCues.length).toBeGreaterThan(0);
    for (const cue of hiddenCues) expect(fired).not.toContain(cue);
    // Everything else fired exactly once, in order, up to the finish
    const expected = cueSchedule(PLAN)
      .map(describeCue)
      .filter((cue) => !hiddenCues.includes(cue));
    expect(fired).toEqual(expected);
  });
});
