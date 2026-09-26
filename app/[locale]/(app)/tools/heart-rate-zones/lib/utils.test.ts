import { describe, expect, it } from "vitest";

import { calculateHeartRateZones, isValidRestingHeartRate } from "./utils";

import type { TFunction } from "locales/client";

const t = ((key: string) => key) as unknown as TFunction;

describe("heart rate zones", () => {
  it("uses 220 − age without a resting pulse", () => {
    const { maxHeartRate, restingHeartRate, zones } = calculateHeartRateZones(30, t);
    expect({ maxHeartRate, restingHeartRate }).toEqual({ maxHeartRate: 190, restingHeartRate: null });
    expect(zones.map(({ minHR, maxHR }) => [minHR, maxHR])).toEqual([
      [95, 114],
      [114, 133],
      [133, 152],
      [152, 171],
      [171, 190],
    ]);
  });

  it("uses the heart rate reserve (Karvonen) with a resting pulse", () => {
    const { restingHeartRate, zones } = calculateHeartRateZones(30, t, 60);
    expect(restingHeartRate).toBe(60);
    // 60 + 50 % × (190 − 60) = 125
    expect(zones.map(({ minHR, maxHR }) => [minHR, maxHR])).toEqual([
      [125, 138],
      [138, 151],
      [151, 164],
      [164, 177],
      [177, 190],
    ]);
  });

  it("ignores a resting pulse out of range or above the maximum", () => {
    expect(calculateHeartRateZones(30, t, 20).restingHeartRate).toBeNull();
    expect(isValidRestingHeartRate(65, 190)).toBe(true);
    expect(isValidRestingHeartRate(125, 190)).toBe(false);
    expect(isValidRestingHeartRate(110, 105)).toBe(false);
    expect(isValidRestingHeartRate(null, 190)).toBe(false);
  });
});
