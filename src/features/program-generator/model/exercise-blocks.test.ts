import { describe, expect, it } from "vitest";

import { BLOCK_NOTES, EXERCISE_NOTES } from "./generator-texts";
import { exerciseBlockOf } from "./exercise-blocks";

describe("exerciseBlockOf", () => {
  it("recognises the warm-up and cool-down notes in every language", () => {
    for (const note of Object.values(BLOCK_NOTES.warmup)) expect(exerciseBlockOf(note)).toBe("warmup");
    for (const note of Object.values(BLOCK_NOTES.cooldown)) expect(exerciseBlockOf(` ${note} `)).toBe("cooldown");
  });

  it("treats every other note as the work of the day", () => {
    for (const notes of Object.values(EXERCISE_NOTES)) for (const note of Object.values(notes)) expect(exerciseBlockOf(note)).toBe("main");
    expect(exerciseBlockOf("Ma note de coach")).toBe("main");
    expect(exerciseBlockOf(null)).toBe("main");
  });
});
