import { describe, expect, it } from "vitest";

import { defaultSettings } from "../../model/settings";
import { pauseRun, startRun } from "../../model/session";
import { compilePlan } from "../../model/plan";
import {
  ceilSeconds,
  countdownText,
  guideStep,
  livePosition,
  selectCountdownSeconds,
  selectGuideStep,
  selectIndex,
  selectPlanPermille,
  selectRemainingMs,
  selectTotalRemainingSeconds,
} from "./live-state";

import type { HiitRun } from "../../model/types";
import type { LiveInput } from "./live-state";

const START = 1_700_000_000_000;

// Tabata, 1 block, prepare 10 s: 10 + 8 × 20 + 7 × 10 = 240 s
function tabata(overrides: Partial<ReturnType<typeof defaultSettings>> = {}) {
  const run = startRun({ ...defaultSettings(), moves: ["burpee"], ...overrides }, {}, START, "test");
  return { run, plan: compilePlan(run.settings) };
}

const at = (run: HiitRun, plan: ReturnType<typeof compilePlan>, offsetMs: number): LiveInput => ({ run, plan, now: START + offsetMs });

describe("ceilSeconds / countdownText", () => {
  it("rounds the time left up to the second, never below 0", () => {
    expect(ceilSeconds(19_200)).toBe(20);
    expect(ceilSeconds(20_000)).toBe(20);
    expect(ceilSeconds(20_000.000000004)).toBe(20);
    expect(ceilSeconds(1)).toBe(1);
    expect(ceilSeconds(0)).toBe(0);
    expect(ceilSeconds(-5)).toBe(0);
    expect(ceilSeconds(Number.NaN)).toBe(0);
    expect(ceilSeconds(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("shows only the seconds below one minute, m:ss above, and a dash for anything else", () => {
    expect(countdownText(17)).toBe("17");
    expect(countdownText(0)).toBe("0");
    expect(countdownText(59)).toBe("59");
    expect(countdownText(60)).toBe("1:00");
    expect(countdownText(600)).toBe("10:00");
    expect(countdownText(Number.NaN)).toBe("—");
    expect(countdownText(-1)).toBe("—");
    expect(countdownText(Number.POSITIVE_INFINITY)).toBe("—");
  });
});

describe("live selectors", () => {
  it("give nothing but safe defaults without a run", () => {
    const empty: LiveInput = { run: null, plan: null, now: START };
    expect(livePosition(empty)).toBeNull();
    expect(selectIndex(empty)).toBe(-1);
    expect(selectRemainingMs(empty)).toBe(0);
    expect(selectCountdownSeconds(empty)).toBe(0);
    expect(selectTotalRemainingSeconds(empty)).toBe(0);
    expect(selectPlanPermille(empty)).toBe(0);
    expect(selectGuideStep(5)(empty)).toBe(0);
  });

  it("follow the plan from the wall clock", () => {
    const { run, plan } = tabata();
    expect(plan.totalMs).toBe(240_000);
    expect(selectIndex(at(run, plan, 0))).toBe(0);
    expect(selectCountdownSeconds(at(run, plan, 0))).toBe(10);
    expect(selectTotalRemainingSeconds(at(run, plan, 0))).toBe(240);
    // 0.8 s left in the prepare countdown still shows 1
    expect(selectCountdownSeconds(at(run, plan, 9_200))).toBe(1);
    // An exact boundary belongs to the next interval (the first work)
    expect(selectIndex(at(run, plan, 10_000))).toBe(1);
    expect(selectCountdownSeconds(at(run, plan, 10_000))).toBe(20);
    expect(selectRemainingMs(at(run, plan, 10_250))).toBe(19_750);
    expect(selectPlanPermille(at(run, plan, 120_000))).toBe(500);
  });

  it("stop at the end of the plan without going negative", () => {
    const { run, plan } = tabata();
    const end = at(run, plan, 10 * 60_000);
    expect(selectIndex(end)).toBe(plan.intervals.length);
    expect(selectRemainingMs(end)).toBe(0);
    expect(selectCountdownSeconds(end)).toBe(0);
    expect(selectTotalRemainingSeconds(end)).toBe(0);
    expect(selectPlanPermille(end)).toBe(1000);
  });

  it("freeze while paused, whatever the time", () => {
    const { run, plan } = tabata();
    const paused = pauseRun(run, START + 15_000, plan);
    const later = selectCountdownSeconds(at(paused, plan, 60_000));
    expect(later).toBe(selectCountdownSeconds(at(paused, plan, 15_000)));
    expect(later).toBe(15);
    expect(selectIndex(at(paused, plan, 60_000))).toBe(1);
  });

  it("never count time before the start (device clock set back)", () => {
    const { run, plan } = tabata();
    const before = at(run, plan, -30_000);
    expect(selectIndex(before)).toBe(0);
    expect(selectCountdownSeconds(before)).toBe(10);
    expect(selectPlanPermille(before)).toBe(0);
  });
});

describe("guideStep", () => {
  it("splits the interval in equal slices and keeps the last step to the end", () => {
    expect(guideStep(0, 180_000, 5)).toBe(0);
    expect(guideStep(35_999, 180_000, 5)).toBe(0);
    expect(guideStep(36_000, 180_000, 5)).toBe(1);
    expect(guideStep(179_999, 180_000, 5)).toBe(4);
    expect(guideStep(180_000, 180_000, 5)).toBe(4);
  });

  it("returns the first step for anything invalid", () => {
    expect(guideStep(-1, 180_000, 5)).toBe(0);
    expect(guideStep(Number.NaN, 180_000, 5)).toBe(0);
    expect(guideStep(1000, 0, 5)).toBe(0);
    expect(guideStep(1000, 180_000, 0)).toBe(0);
  });

  it("follows the warm-up interval of a run", () => {
    const { run, plan } = tabata({ warmupS: 180 });
    // prepare 10 s, then the 3 min warm-up
    expect(selectGuideStep(5)(at(run, plan, 10_000))).toBe(0);
    expect(selectGuideStep(5)(at(run, plan, 10_000 + 100_000))).toBe(2);
  });
});
