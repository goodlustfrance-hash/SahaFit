import { describe, expect, it } from "vitest";

import { makeConfig, makeHeader, makeSummary, T0, testUuid } from "../../sync/test-fixtures";
import { calibrationFromRun, manualCalibration, pickCalibrationRun, sanitizeStoredStepLength } from "./step-calibration";

import type { RunSummary } from "../../model/types";

const measuredSteps: RunSummary["steps"] = { source: "motion", status: "estimated", count: 7_500, cadenceSpm: 170, coverage: 0.99 };
const quality = (coverage: number, gapCount = 0): RunSummary["quality"] => ({ ...makeSummary().quality, coverage, gapCount });

describe("manualCalibration", () => {
  it("computes the length of one step", () => {
    const value = manualCalibration(100, 128, T0);
    expect(value).toMatchObject({ source: "manual", distanceM: 100, steps: 128, runId: null, calibratedAt: T0 });
    expect(value?.stepLengthM).toBeCloseTo(0.78125, 10);
  });

  it("refuses measurements that cannot be trusted", () => {
    expect(manualCalibration(50, 60, T0)).toBeNull(); // too short for the GPS or a tape error
    expect(manualCalibration(100, 0, T0)).toBeNull();
    expect(manualCalibration(100, 20, T0)).toBeNull(); // 5 m per step
    expect(manualCalibration(Number.NaN, 100, T0)).toBeNull();
  });
});

describe("pickCalibrationRun", () => {
  it("uses the latest run where GPS and steps cover the same time", () => {
    const older = makeHeader({
      id: testUuid(1),
      summary: makeSummary({ startedAt: T0, distanceM: 6_000, steps: measuredSteps, quality: quality(0.99) }),
    });
    const newer = makeHeader({
      id: testUuid(2),
      summary: makeSummary({
        startedAt: T0 + 86_400_000,
        distanceM: 5_000,
        steps: { ...measuredSteps, count: 6_250 },
        quality: quality(0.98),
      }),
    });
    const candidate = pickCalibrationRun([older, newer]);
    expect(candidate).toMatchObject({ runId: testUuid(2), distanceM: 5_000, steps: 6_250 });
    expect(candidate?.stepLengthM).toBeCloseTo(0.8, 10);
    expect(calibrationFromRun(candidate!, T0)).toMatchObject({ source: "run", runId: testUuid(2), stepLengthM: candidate!.stepLengthM });
  });

  it("ignores runs whose distance and steps do not describe the same stretch", () => {
    const headers = [
      makeHeader({ summary: makeSummary({ steps: measuredSteps, quality: quality(0.9) }) }), // GPS gaps in coverage
      makeHeader({ summary: makeSummary({ steps: measuredSteps, quality: quality(0.99, 1) }) }), // a gap
      makeHeader({ summary: makeSummary({ steps: { ...measuredSteps, coverage: 0.5 }, quality: quality(0.99) }) }), // sensor silent
      makeHeader({ summary: makeSummary({ steps: { ...measuredSteps, source: "distance_estimate" }, quality: quality(0.99) }) }),
      makeHeader({ summary: makeSummary({ distanceSource: "manual", steps: measuredSteps, quality: quality(0.99) }) }),
      makeHeader({ config: makeConfig({ mode: "treadmill" }), summary: makeSummary({ steps: measuredSteps, quality: quality(0.99) }) }),
      makeHeader({ status: "recording", summary: makeSummary({ steps: measuredSteps, quality: quality(0.99) }) }),
      makeHeader({ summary: null }),
    ];
    expect(pickCalibrationRun(headers)).toBeNull();
  });
});

describe("sanitizeStoredStepLength", () => {
  it("keeps a valid stored value and drops anything inconsistent", () => {
    const valid = { stepLengthM: 0.8, distanceM: 100, steps: 125, source: "manual", runId: null, calibratedAt: T0 };
    expect(sanitizeStoredStepLength(valid)).toEqual(valid);
    expect(sanitizeStoredStepLength({ ...valid, stepLengthM: 3 })).toBeNull();
    expect(sanitizeStoredStepLength({ ...valid, steps: "x" })).toBeNull();
    expect(sanitizeStoredStepLength(null)).toBeNull();
  });
});
