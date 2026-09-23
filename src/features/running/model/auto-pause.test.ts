import { describe, expect, it } from "vitest";

import { gpsSequence } from "./test-utils/synthetic-motion";
import { DEFAULT_ENGINE_CONFIG } from "./config";
import { createAutoPauseDetector } from "./auto-pause";

import type { GpsSample } from "./test-utils/synthetic-motion";
import type { AutoPauseInput, AutoPauseRunState } from "./auto-pause";

interface Decision {
  action: "pause" | "resume";
  since: number;
  at: number;
}

/** Feeds the fixes and applies each decision to the run state, as the service does. */
function drive(fixes: readonly AutoPauseInput[], initial: AutoPauseRunState = { recording: true, pausedAutomatically: false }) {
  const detector = createAutoPauseDetector();
  let state = initial;
  const decisions: Decision[] = [];
  for (const fix of fixes) {
    const decision = detector.update(fix, state);
    if (!decision) continue;
    decisions.push({ ...decision, at: fix.t });
    state = decision.action === "pause" ? { recording: false, pausedAutomatically: true } : { recording: true, pausedAutomatically: false };
  }
  return decisions;
}

const run = (durationMs: number, mps: number) => ({ durationMs, fromMps: mps, toMps: mps });
const change = (durationMs: number, fromMps: number, toMps: number) => ({ durationMs, fromMps, toMps });
const startOf = (samples: readonly GpsSample[]) => samples[0].t;

describe("createAutoPauseDetector", () => {
  it("pauses once at a 30 s traffic light and resumes once, dated when the stop and the restart began", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const phases = [run(60_000, 3), change(3_000, 3, 0), run(30_000, 0), change(3_000, 0, 3), run(60_000, 3)];
      const fixes = gpsSequence({ seed, phases });
      const t0 = startOf(fixes);
      const decisions = drive(fixes);
      expect(decisions.map((d) => d.action)).toEqual(["pause", "resume"]);
      const [pause, resume] = decisions;
      // Stopped at 63 s: the window starts when the reported speed fell below 0.5 m/s (about 62.5 s)
      expect(pause.since - t0).toBeGreaterThanOrEqual(61_000);
      expect(pause.since - t0).toBeLessThanOrEqual(64_000);
      expect(pause.at - pause.since).toBeGreaterThanOrEqual(DEFAULT_ENGINE_CONFIG.autoPauseStopConfirmMs);
      // Restarted at 93 s: dated at the last fix still at the stop point (never after the restart, so that the engine
      // counts the departure from the stop), confirmed once moving is sustained
      expect(resume.since - t0).toBeGreaterThanOrEqual(89_000);
      expect(resume.since - t0).toBeLessThanOrEqual(94_000);
      expect(resume.at - resume.since).toBeGreaterThanOrEqual(DEFAULT_ENGINE_CONFIG.autoPauseMoveConfirmMs);
    }
  });

  it("never pauses a slow walk at 1 m/s, with or without a reported speed", () => {
    for (const seed of [6, 7, 8]) {
      expect(drive(gpsSequence({ seed, phases: [run(600_000, 1)], speedNoiseMps: 0.1 }))).toEqual([]);
      expect(drive(gpsSequence({ seed, phases: [run(600_000, 1)], reportSpeed: false }))).toEqual([]);
    }
  });

  it("without a reported speed, needs a longer stop but still dates it from its start", () => {
    const fixes = gpsSequence({ seed: 9, phases: [run(60_000, 3), run(90_000, 0), run(60_000, 3)], reportSpeed: false, noiseSigmaM: 2 });
    const t0 = startOf(fixes);
    const decisions = drive(fixes);
    expect(decisions.map((d) => d.action)).toEqual(["pause", "resume"]);
    // 2 x 8 m / 0.5 m/s = 32 s of stillness before deciding
    expect(decisions[0].at - decisions[0].since).toBeGreaterThanOrEqual(32_000);
    // Stopped at 60 s; without speed the start is known to the time needed to cross the 8 m radius (~3 s at 3 m/s)
    expect(decisions[0].since - t0).toBeGreaterThanOrEqual(56_000);
    expect(decisions[0].since - t0).toBeLessThanOrEqual(64_000);
    // Restarted at 150 s: dated at the last fix at the stop point, a few seconds early at most (standing, no metre lost)
    expect(decisions[1].since - t0).toBeGreaterThanOrEqual(145_000);
    expect(decisions[1].since - t0).toBeLessThanOrEqual(151_000);
  });

  it("does not resume on GPS jitter while standing (hysteresis)", () => {
    for (const seed of [10, 11, 12]) {
      // AR(1) drift of 4 m and speed noise while standing for 10 minutes
      const fixes = gpsSequence({ seed, phases: [run(600_000, 0)], noiseSigmaM: 4, noiseRho: 0.9, speedNoiseMps: 0.3 });
      expect(drive(fixes, { recording: false, pausedAutomatically: true })).toEqual([]);
    }
    // Without reported speed, from a real stop: the pause centroid keeps being refined, 3 m of drift never restarts
    for (const seed of [19, 20, 21]) {
      const fixes = gpsSequence({ seed, phases: [run(30_000, 3), run(600_000, 0)], noiseSigmaM: 3, noiseRho: 0.9, reportSpeed: false });
      expect(drive(fixes).map((d) => d.action)).toEqual(["pause"]);
    }
  });

  it("never ends a manual pause", () => {
    const fixes = gpsSequence({ seed: 13, phases: [run(30_000, 0), run(120_000, 3)] });
    expect(drive(fixes, { recording: false, pausedAutomatically: false })).toEqual([]);
  });

  it("never takes a loss of GPS for a stop", () => {
    const fixes = gpsSequence({ seed: 14, phases: [run(300_000, 3)] });
    // No fix at all between 60 s and 240 s (tunnel)
    const withHole = fixes.filter((fix) => fix.t - startOf(fixes) < 60_000 || fix.t - startOf(fixes) > 240_000);
    expect(drive(withHole)).toEqual([]);
    // Too inaccurate fixes while standing are not evidence either
    const blurred = gpsSequence({ seed: 15, phases: [run(120_000, 0)], accuracy: DEFAULT_ENGINE_CONFIG.rejectAccuracyM + 1 });
    expect(drive(blurred)).toEqual([]);
  });

  it("does not bridge a silence: the stop window restarts after a gap", () => {
    const fixes = gpsSequence({ seed: 16, phases: [run(200_000, 0)] });
    const t0 = startOf(fixes);
    // Fixes every 20 s only (above gapMs): never a continuous window
    expect(drive(fixes.filter((fix) => (fix.t - t0) % 20_000 === 0))).toEqual([]);
  });

  it("does not pause while the cadence shows the runner stepping on the spot", () => {
    const fixes = gpsSequence({ seed: 17, phases: [run(60_000, 0)] }).map((fix) => ({ ...fix, cadenceSpm: 150 }));
    expect(drive(fixes)).toEqual([]);
    const notStepping = gpsSequence({ seed: 17, phases: [run(60_000, 0)] }).map((fix) => ({ ...fix, cadenceSpm: 0 }));
    expect(drive(notStepping).map((d) => d.action)).toEqual(["pause"]);
  });

  it("resumes on distance alone when no speed is reported", () => {
    const fixes = gpsSequence({ seed: 18, phases: [run(60_000, 0), run(60_000, 2.5)], reportSpeed: false, noiseSigmaM: 2 });
    const decisions = drive(fixes, { recording: false, pausedAutomatically: true });
    expect(decisions.map((d) => d.action)).toEqual(["resume"]);
    // Confirmed 12 m from the pause centroid, dated at the departure from the stop point (60 s)
    expect(decisions[0].since - startOf(fixes)).toBeGreaterThanOrEqual(55_000);
    expect(decisions[0].since - startOf(fixes)).toBeLessThanOrEqual(61_000);
  });

  it("dates the restart at the last fix still at the stop point, not at the first fix already far from it", () => {
    // Clean fixes without speed: standing 60 s at the pause point, then 3 m/s. The moving window starts 12 m away
    // (4 s after the departure); the restart must be dated at the departure so that no metre is lost.
    const fixes: AutoPauseInput[] = [];
    for (let second = 0; second <= 90; second++) {
      const metres = Math.max(0, second - 60) * 3;
      fixes.push({ t: second * 1000, lat: 45 + metres / 111_195, lon: 4, accuracy: 5, speed: null });
    }
    const decisions = drive(fixes, { recording: false, pausedAutomatically: true });
    expect(decisions.map((d) => d.action)).toEqual(["resume"]);
    expect(decisions[0].since).toBe(60_000);
  });

  it("ignores invalid, duplicated and out of order fixes", () => {
    const detector = createAutoPauseDetector();
    const state = { recording: true, pausedAutomatically: false };
    const base: AutoPauseInput = { t: 1000, lat: 45, lon: 4, accuracy: 5, speed: 0 };
    expect(detector.update({ ...base, lat: Number.NaN }, state)).toBeNull();
    expect(detector.update({ ...base, lat: 95 }, state)).toBeNull();
    expect(detector.update({ ...base, lat: 0, lon: 0 }, state)).toBeNull();
    expect(detector.update({ ...base, accuracy: -1 }, state)).toBeNull();
    // Only duplicates of the same instant: no stationary window can form
    for (let i = 0; i < 20; i++) expect(detector.update(base, state)).toBeNull();
    for (let i = 0; i < 20; i++) expect(detector.update({ ...base, t: 900 - i }, state)).toBeNull();
    detector.reset();
    // After a reset the same fixes are usable again: 7 still fixes 1 s apart make a 6 s stop
    const decisions = Array.from({ length: 7 }, (_, i) => detector.update({ ...base, t: 1000 + i * 1000 }, state));
    expect(decisions.filter(Boolean)).toEqual([{ action: "pause", since: 1000 }]);
  });
});
