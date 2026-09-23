import { describe, expect, it } from "vitest";

import { makeSummary } from "../../sync/test-fixtures";
import { summaryProvenance } from "./metric-provenance";

describe("summaryProvenance", () => {
  it("marks a clean GPS run as measured, calories as estimated", () => {
    const p = summaryProvenance(makeSummary(), "free");
    expect(p.distance).toEqual({ kind: "measured", reason: null });
    expect(p.pace).toEqual({ kind: "measured", reason: "pace_observed" });
    expect(p.activeTime.kind).toBe("measured");
    expect(p.movingTime).toEqual({ kind: "estimated", reason: "moving_gps" });
    expect(p.calories).toEqual({ kind: "estimated", reason: "calories_model" });
    expect(p.steps).toEqual({ kind: "unavailable", reason: "steps_none" });
    expect(p.cadence).toEqual({ kind: "unavailable", reason: "steps_none" });
    expect(p.elevation).toEqual({ kind: "unavailable", reason: "elevation_insufficient" });
  });

  it("marks a GPS distance with gaps as partial and says why calories are partial or missing", () => {
    const base = makeSummary();
    const summary = makeSummary({
      quality: { ...base.quality, gapCount: 2 },
      calories: { ...base.calories, status: "partial" },
    });
    const p = summaryProvenance(summary, "free");
    expect(p.distance).toEqual({ kind: "partial", reason: "gps_gaps" });
    // The pace uses the observed time: still consistent
    expect(p.pace.kind).toBe("measured");
    expect(p.calories).toEqual({ kind: "partial", reason: "calories_unobserved" });

    const noWeight = makeSummary({ calories: { status: "unavailable", activeKcal: null, reason: "no_weight", weightKg: null, model: "m" } });
    expect(summaryProvenance(noWeight, "free").calories).toEqual({ kind: "unavailable", reason: "no_weight" });
  });

  it("never calls a GPS run without any accepted position measured", () => {
    const base = makeSummary();
    const summary = makeSummary({ distanceM: 0, avgPaceSecPerKm: null, quality: { ...base.quality, acceptedFixes: 0 } });
    const p = summaryProvenance(summary, "free");
    expect(p.distance).toEqual({ kind: "unavailable", reason: "no_gps_position" });
    expect(p.pace).toEqual({ kind: "unavailable", reason: "no_gps_position" });
  });

  it("explains a treadmill run without distance, then with a manual distance", () => {
    const withoutDistance = makeSummary({ distanceSource: "none", distanceM: 0, avgPaceSecPerKm: null, movingMs: null });
    const p = summaryProvenance(withoutDistance, "treadmill");
    expect(p.distance).toEqual({ kind: "unavailable", reason: "treadmill_enter_distance" });
    expect(p.movingTime).toEqual({ kind: "unavailable", reason: "treadmill_no_gps" });
    expect(p.elevation).toEqual({ kind: "unavailable", reason: "treadmill_no_gps" });
    const noSpeed = makeSummary({
      distanceSource: "none",
      distanceM: 0,
      avgPaceSecPerKm: null,
      calories: { status: "unavailable", activeKcal: null, reason: "no_speed_data", weightKg: 70, model: "m" },
    });
    expect(summaryProvenance(noSpeed, "treadmill").calories).toEqual({ kind: "unavailable", reason: "treadmill_enter_distance" });
    expect(summaryProvenance(noSpeed, "free").calories).toEqual({ kind: "unavailable", reason: "no_speed_data" });

    const manual = makeSummary({ distanceSource: "manual", distanceM: 5000, avgPaceSecPerKm: 360, movingMs: null });
    const q = summaryProvenance(manual, "treadmill");
    expect(q.distance).toEqual({ kind: "manual", reason: "manual_distance" });
    expect(q.pace).toEqual({ kind: "manual", reason: "pace_manual" });
  });

  it("says when the pace cannot be computed on a very short distance", () => {
    const p = summaryProvenance(makeSummary({ distanceM: 0.4, avgPaceSecPerKm: null }), "free");
    expect(p.distance.kind).toBe("measured");
    expect(p.pace).toEqual({ kind: "unavailable", reason: "too_short" });
  });

  it("labels step sources and partial coverage", () => {
    const motion = makeSummary({ steps: { source: "motion", status: "estimated", count: 5000, cadenceSpm: 170, coverage: 0.95 } });
    expect(summaryProvenance(motion, "free").steps).toEqual({ kind: "estimated", reason: "steps_motion" });
    expect(summaryProvenance(motion, "free").cadence).toEqual({ kind: "estimated", reason: "steps_motion" });

    const partial = makeSummary({ steps: { source: "motion", status: "estimated", count: 3000, cadenceSpm: 168, coverage: 0.6 } });
    expect(summaryProvenance(partial, "free").steps).toEqual({ kind: "partial", reason: "steps_coverage" });

    const native = makeSummary({ steps: { source: "native", status: "measured", count: 5000, cadenceSpm: null, coverage: 1 } });
    expect(summaryProvenance(native, "free").steps).toEqual({ kind: "measured", reason: "steps_native" });
    expect(summaryProvenance(native, "free").cadence).toEqual({ kind: "unavailable", reason: "cadence_short" });

    const fromDistance = makeSummary({ steps: { source: "distance_estimate", status: "estimated", count: 4000, cadenceSpm: 160, coverage: 1 } });
    expect(summaryProvenance(fromDistance, "free").steps).toEqual({ kind: "estimated", reason: "steps_distance" });
  });

  it("shows elevation only when the engine estimated it", () => {
    const summary = makeSummary({ elevation: { status: "estimated", gainM: 42, lossM: 40 } });
    expect(summaryProvenance(summary, "free").elevation).toEqual({ kind: "estimated", reason: "elevation_gps" });
  });
});
