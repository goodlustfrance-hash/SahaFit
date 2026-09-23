import { describe, expect, it } from "vitest";

import { liveCadenceView } from "./live-cadence";

describe("live cadence tile", () => {
  it("shows the current cadence of the motion sensor, with the run average labelled next to it", () => {
    expect(liveCadenceView({ phase: "recording", stepsState: "active", currentSpm: 172.4, steps: { source: "motion", cadenceSpm: 168 } })).toEqual({
      kind: "current",
      valueSpm: 172.4,
      averageSpm: 168,
      reason: null,
    });
  });

  it("never replaces a missing current cadence with the run average (runner stopped at a light)", () => {
    // The detector returns null 2 s after the last step; the average of the run is still 168 spm
    const stopped = liveCadenceView({ phase: "recording", stepsState: "active", currentSpm: null, steps: { source: "motion", cadenceSpm: 168 } });
    expect(stopped).toEqual({ kind: "current", valueSpm: null, averageSpm: 168, reason: "no_rhythm" });
    const paused = liveCadenceView({ phase: "paused", stepsState: "active", currentSpm: null, steps: { source: "motion", cadenceSpm: 168 } });
    expect(paused).toEqual({ kind: "current", valueSpm: null, averageSpm: 168, reason: "paused" });
  });

  it("keeps the same definition while the sensor starts, even if the summary still estimates steps from the distance", () => {
    // Before the first step sample, a calibrated step length gives a distance based estimate: it is not shown as current
    const view = liveCadenceView({ phase: "recording", stepsState: "active", currentSpm: null, steps: { source: "distance_estimate", cadenceSpm: 150 } });
    expect(view).toEqual({ kind: "current", valueSpm: null, averageSpm: null, reason: "no_rhythm" });
  });

  it("labels a cadence derived from the distance as an estimated average", () => {
    // 2 km in 10 min with a 1.2 m step: 166.7 spm, which is the GPS speed divided by the step length
    const view = liveCadenceView({ phase: "recording", stepsState: "unavailable", currentSpm: null, steps: { source: "distance_estimate", cadenceSpm: 166.7 } });
    expect(view).toEqual({ kind: "average_estimate", valueSpm: 166.7, averageSpm: null, reason: null });
    const early = liveCadenceView({ phase: "recording", stepsState: "off", currentSpm: null, steps: { source: "distance_estimate", cadenceSpm: null } });
    expect(early).toEqual({ kind: "average_estimate", valueSpm: null, averageSpm: null, reason: "not_enough" });
  });

  it("shows no cadence without step data, and never a non finite value", () => {
    expect(liveCadenceView({ phase: "recording", stepsState: "off", currentSpm: null, steps: { source: "none", cadenceSpm: null } })).toEqual({
      kind: "none",
      valueSpm: null,
      averageSpm: null,
      reason: "no_data",
    });
    const broken = liveCadenceView({ phase: "recording", stepsState: "active", currentSpm: Number.NaN, steps: { source: "motion", cadenceSpm: Infinity } });
    expect(broken).toEqual({ kind: "current", valueSpm: null, averageSpm: null, reason: "no_rhythm" });
  });
});
