import { describe, expect, it } from "vitest";

import { timeSetSeconds } from "./time-set-seconds";

describe("timeSetSeconds", () => {
  it("adds the minutes and seconds of the TIME column", () => {
    expect(timeSetSeconds({ types: ["TIME"], valuesInt: [1], valuesSec: [30] })).toBe(90);
    expect(timeSetSeconds({ types: ["TIME"], valuesInt: [1], valuesSec: [0] })).toBe(60);
    expect(timeSetSeconds({ types: ["TIME"], valuesInt: [0], valuesSec: [20] })).toBe(20);
  });

  it("reads the TIME column, not the first one", () => {
    expect(timeSetSeconds({ types: ["BODYWEIGHT", "TIME"], valuesInt: [0, 2], valuesSec: [0, 15] })).toBe(135);
  });

  it("reads older sets that keep the whole duration in seconds", () => {
    expect(timeSetSeconds({ types: ["TIME"], valuesSec: [90] })).toBe(90);
  });

  it("returns 0 without a TIME column or a usable value, never NaN or negative", () => {
    expect(timeSetSeconds({ types: ["REPS"], valuesInt: [10], valuesSec: [30] })).toBe(0);
    expect(timeSetSeconds({ types: ["TIME"] })).toBe(0);
    expect(timeSetSeconds({ types: ["TIME"], valuesInt: null, valuesSec: null })).toBe(0);
    expect(timeSetSeconds({ types: ["TIME"], valuesInt: [Number.NaN], valuesSec: [-5] })).toBe(0);
    expect(timeSetSeconds({ types: ["TIME"], valuesInt: [Infinity], valuesSec: [10] })).toBe(10);
  });
});
