import { describe, expect, it } from "vitest";

import { formatSuggestedSets } from "./format-suggested-sets";

describe("formatSuggestedSets", () => {
  it("formats sets and reps", () => {
    const set = { types: ["REPS", "WEIGHT"], valuesInt: [10, 0], valuesSec: [] };
    expect(formatSuggestedSets([set, set, set, set])).toBe("4 × 10");
  });

  it("shows a range when reps differ", () => {
    expect(
      formatSuggestedSets([
        { types: ["WEIGHT", "REPS"], valuesInt: [20, 10], valuesSec: [] },
        { types: ["WEIGHT", "REPS"], valuesInt: [20, 12], valuesSec: [] },
      ]),
    ).toBe("2 × 10-12");
  });

  it("formats timed sets", () => {
    const round = { types: ["TIME"], valuesInt: [2], valuesSec: [30] };
    expect(formatSuggestedSets([round, round, round])).toBe("3 × 2 min 30 s");
    expect(formatSuggestedSets([{ types: ["TIME"], valuesInt: [0], valuesSec: [45] }])).toBe("1 × 45 s");
  });

  it("returns null without target", () => {
    expect(formatSuggestedSets([])).toBeNull();
    expect(formatSuggestedSets([{ types: ["REPS"], valuesInt: [], valuesSec: [] }])).toBeNull();
  });
});
