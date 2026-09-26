import { describe, expect, it } from "vitest";

import { assessEffort, assessRestingHeartRate, bodyMassIndex, keytelKcalPerMinute, restingLimits } from "./heart-assessment";

describe("resting pulse bands", () => {
  it("places a pulse in the band of the person's age and sex", () => {
    expect(assessRestingHeartRate(52, 30, "male")).toMatchObject({ band: "athlete", level: 0, group: "26-35", flag: null });
    expect(assessRestingHeartRate(64, 30, "male").band).toBe("good");
    expect(assessRestingHeartRate(64, 30, "female").band).toBe("excellent");
    expect(assessRestingHeartRate(93, 40, "male")).toMatchObject({ band: "poor", level: 6 });
    expect(assessRestingHeartRate(72, 60, "female").band).toBe("above_average");
  });

  it("takes the chart between the male and female ones when the sex is not given", () => {
    expect(restingLimits(30, null)).toEqual([57, 63, 67, 71, 75, 82]);
    expect(restingLimits(30, "other")).toEqual(restingLimits(30, null));
  });

  it("flags a pulse under 40 or over 100 at rest", () => {
    expect(assessRestingHeartRate(38, 30, "male").flag).toBe("low");
    expect(assessRestingHeartRate(104, 30, "female").flag).toBe("high");
  });
});

describe("effort pulse", () => {
  const zones = [
    { minHR: 95, maxHR: 114 },
    { minHR: 114, maxHR: 133 },
    { minHR: 133, maxHR: 152 },
    { minHR: 152, maxHR: 171 },
    { minHR: 171, maxHR: 190 },
  ];

  it("finds the zone the pulse is in, and its share of the maximum", () => {
    expect(assessEffort(140, 190, zones)).toEqual({ zone: 2, percentOfMax: 74 });
    expect(assessEffort(114, 190, zones).zone).toBe(1);
    expect(assessEffort(190, 190, zones).zone).toBe(4);
  });

  it("tells a pulse under the zones or over the maximum", () => {
    expect(assessEffort(80, 190, zones).zone).toBe(-1);
    expect(assessEffort(196, 190, zones)).toEqual({ zone: 5, percentOfMax: 103 });
  });
});

describe("calories and BMI", () => {
  it("estimates the calories burned per minute from the pulse (Keytel)", () => {
    expect(keytelKcalPerMinute(140, 80, 30, "male")).toBeCloseTo(13.2, 1);
    expect(keytelKcalPerMinute(140, 60, 30, "female")).toBeCloseTo(8.8, 1);
    expect(keytelKcalPerMinute(40, 60, 20, "female")).toBe(0);
  });

  it("computes the body mass index", () => {
    expect(bodyMassIndex(180, 75)).toBe(23.1);
  });
});
