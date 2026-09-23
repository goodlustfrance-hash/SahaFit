import { describe, expect, it } from "vitest";

import {
  MIN_CALIBRATION_DISTANCE_M,
  calibrateStepLength,
  distanceFromSteps,
  stepLengthFromStride,
  stepsFromDistance,
  strideFromStepLength,
} from "./stride";

describe("calibrateStepLength", () => {
  it("divides the distance by the number of steps (a step, not a stride)", () => {
    expect(calibrateStepLength(400, 500)).toBeCloseTo(0.8, 12);
    expect(calibrateStepLength(1000, 1000)).toBe(1);
  });

  it("accepts the bounds of the plausible range", () => {
    expect(calibrateStepLength(300, 1000)).toBeCloseTo(0.3, 12);
    expect(calibrateStepLength(250, 100)).toBe(2.5);
  });

  it("rejects implausible lengths instead of clamping them", () => {
    expect(calibrateStepLength(400, 2000)).toBeNull(); // 0.2 m
    expect(calibrateStepLength(400, 100)).toBeNull(); // 4 m: a stride count entered as steps, or a GPS error
  });

  it("rejects too short calibrations and invalid inputs", () => {
    expect(calibrateStepLength(MIN_CALIBRATION_DISTANCE_M - 1, 100)).toBeNull();
    expect(calibrateStepLength(400, 0)).toBeNull();
    expect(calibrateStepLength(400, -10)).toBeNull();
    expect(calibrateStepLength(Number.NaN, 500)).toBeNull();
    expect(calibrateStepLength(400, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe("stepsFromDistance and distanceFromSteps", () => {
  it("estimates whole steps from a calibrated length", () => {
    expect(stepsFromDistance(1000, 0.8)).toBe(1250);
    expect(stepsFromDistance(1000, 0.75)).toBe(1333);
    expect(stepsFromDistance(0, 0.8)).toBe(0);
  });

  it("returns null without a valid length (never a default step length)", () => {
    expect(stepsFromDistance(1000, null)).toBeNull();
    expect(stepsFromDistance(1000, 0)).toBeNull();
    expect(stepsFromDistance(1000, 3)).toBeNull();
    expect(stepsFromDistance(-1, 0.8)).toBeNull();
    expect(stepsFromDistance(Number.NaN, 0.8)).toBeNull();
  });

  it("estimates a distance from steps", () => {
    expect(distanceFromSteps(1250, 0.8)).toBeCloseTo(1000, 9);
    expect(distanceFromSteps(1250, null)).toBeNull();
    expect(distanceFromSteps(-3, 0.8)).toBeNull();
  });

  it("converts between step and stride", () => {
    expect(strideFromStepLength(0.8)).toBe(1.6);
    expect(stepLengthFromStride(1.6)).toBe(0.8);
  });
});
