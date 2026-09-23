import { describe, expect, it } from "vitest";

import { activeKcal, activeKcalForInterval, metForSpeed, totalKcal } from "./calories";

const kmh = (value: number) => value / 3.6;

describe("calorie formulas", () => {
  it("gives 294 total kcal and 257.25 active kcal for 70 kg, 8 MET, 30 minutes", () => {
    expect(totalKcal(8, 70, 30 * 60_000)).toBeCloseTo(294, 10);
    expect(activeKcal(8, 70, 30 * 60_000)).toBeCloseTo(257.25, 10);
  });

  it("never returns a negative or NaN value", () => {
    expect(activeKcal(0.5, 70, 60_000)).toBe(0);
    expect(totalKcal(8, 0, 60_000)).toBe(0);
    expect(totalKcal(8, 70, -5)).toBe(0);
    expect(totalKcal(Number.NaN, 70, 60_000)).toBe(0);
    expect(activeKcalForInterval(100, 0, 70)).toBe(0);
  });
});

describe("metForSpeed", () => {
  it("returns the Compendium values at the table speeds", () => {
    expect(metForSpeed(kmh(5.6))).toBeCloseTo(4.3, 5); // walking 3.5 mph
    expect(metForSpeed(kmh(8.0))).toBeCloseTo(8.3, 5); // running 5 mph
    expect(metForSpeed(kmh(9.7))).toBeCloseTo(9.8, 5); // running 6 mph
    expect(metForSpeed(kmh(16.1))).toBeCloseTo(14.5, 5); // running 10 mph
  });

  it("uses the standing value when still and never extrapolates above the table", () => {
    expect(metForSpeed(0)).toBe(1.3);
    expect(metForSpeed(-3)).toBe(1.3);
    expect(metForSpeed(Number.NaN)).toBe(1.3);
    expect(metForSpeed(kmh(40))).toBe(23);
  });

  it("increases with speed", () => {
    let previous = 0;
    for (let speed = 0.5; speed <= 25; speed += 0.5) {
      const met = metForSpeed(kmh(speed));
      expect(met).toBeGreaterThanOrEqual(previous);
      previous = met;
    }
  });

  it("gives less energy for a walk-run session than if all of it were run", () => {
    const weight = 70;
    const run = activeKcalForInterval(1000, 5 * 60_000, weight); // 12 km/h
    const walk = activeKcalForInterval(500, 5 * 60_000, weight); // 6 km/h
    const allRun = activeKcalForInterval(2000, 10 * 60_000, weight);
    expect(run + walk).toBeLessThan(allRun);
  });
});
