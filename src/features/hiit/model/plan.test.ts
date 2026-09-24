import { describe, expect, it } from "vitest";

import { defaultSettings, sanitizeSettings } from "./settings";
import { compilePlan, moveFor } from "./plan";

import type { CompiledPlan, HiitSettings } from "./types";

const settingsOf = (patch: Partial<HiitSettings>): HiitSettings => sanitizeSettings({ ...defaultSettings(), ...patch });

const kinds = (plan: CompiledPlan) => plan.intervals.map((interval) => interval.kind);

function expectContiguous(plan: CompiledPlan) {
  let cursor = 0;
  plan.intervals.forEach((interval, i) => {
    expect(interval.index).toBe(i);
    expect(interval.startMs).toBe(cursor);
    expect(interval.durationMs).toBeGreaterThan(0);
    expect(Number.isInteger(interval.durationMs)).toBe(true);
    cursor += interval.durationMs;
  });
  expect(plan.totalMs).toBe(cursor);
  const work = plan.intervals.filter((interval) => interval.kind === "work");
  expect(plan.workMs).toBe(work.reduce((sum, interval) => sum + interval.durationMs, 0));
  expect(work).toHaveLength(plan.plannedRounds);
  expect(work.filter((interval) => interval.lastWork)).toHaveLength(1);
  expect(work[work.length - 1].lastWork).toBe(true);
}

describe("compilePlan", () => {
  it("compiles one Tabata block with a 10 s prepare: 240 s in total, 160 s of work", () => {
    const plan = compilePlan(settingsOf({ moves: ["burpee"] }));
    expect(plan.totalMs).toBe(240_000);
    expect(plan.workMs).toBe(160_000);
    expect(plan.plannedRounds).toBe(8);
    expect(plan.blocks).toBe(1);
    expect(kinds(plan)).toEqual([
      "prepare",
      ...Array.from({ length: 7 }, () => ["work", "rest"]).flat(),
      "work", // nothing after the last work
    ]);
    expectContiguous(plan);
    expect(plan.intervals[0]).toMatchObject({ kind: "prepare", startMs: 0, durationMs: 10_000, nextMove: "burpee", block: null });
    expect(plan.intervals[1]).toMatchObject({ kind: "work", startMs: 10_000, durationMs: 20_000, block: 1, round: 1, move: "burpee" });
    expect(plan.intervals[2]).toMatchObject({ kind: "rest", startMs: 30_000, durationMs: 10_000, block: 1, round: 1, nextMove: "burpee" });
    expect(plan.intervals[15]).toMatchObject({ kind: "work", startMs: 220_000, round: 8, lastWork: true, nextMove: null });
  });

  it("replaces the round rest by the block rest after the last round of a block, and puts nothing after the last work", () => {
    const plan = compilePlan(settingsOf({ blocks: 2, blockRestS: 60, prepareS: 0, moves: ["burpee", "squat"] }));
    // 2 × (8 × 20 + 7 × 10) + 60
    expect(plan.totalMs).toBe(520_000);
    expect(plan.workMs).toBe(320_000);
    expect(plan.plannedRounds).toBe(16);
    const blockRests = plan.intervals.filter((interval) => interval.kind === "block_rest");
    expect(blockRests).toHaveLength(1);
    const blockRest = blockRests[0];
    expect(blockRest).toMatchObject({ block: 1, round: null, durationMs: 60_000, nextMove: "squat", move: null });
    expect(plan.intervals[blockRest.index - 1]).toMatchObject({ kind: "work", block: 1, round: 8, move: "burpee", lastWork: false });
    expect(plan.intervals[blockRest.index + 1]).toMatchObject({ kind: "work", block: 2, round: 1, move: "squat" });
    // No round rest right before the block rest, and the session ends on a work
    expect(plan.intervals.filter((interval) => interval.kind === "rest")).toHaveLength(14);
    expect(plan.intervals[plan.intervals.length - 1]).toMatchObject({ kind: "work", block: 2, round: 8, lastWork: true });
    expectContiguous(plan);
  });

  it("produces no interval for a rest of 0 s", () => {
    const plan = compilePlan(settingsOf({ format: "hiit", workS: 30, restS: 0, rounds: 5, blocks: 2, blockRestS: 45, prepareS: 5 }));
    expect(kinds(plan)).toEqual(["prepare", "work", "work", "work", "work", "work", "block_rest", "work", "work", "work", "work", "work"]);
    expect(plan.totalMs).toBe(5_000 + 10 * 30_000 + 45_000);
    expectContiguous(plan);
  });

  it("produces no interval for a block rest of 0 s", () => {
    const plan = compilePlan(settingsOf({ format: "hiit", workS: 20, restS: 10, rounds: 2, blocks: 3, blockRestS: 0, prepareS: 0 }));
    expect(kinds(plan)).toEqual(["work", "rest", "work", "work", "rest", "work", "work", "rest", "work"]);
    expect(plan.totalMs).toBe(6 * 20_000 + 3 * 10_000);
    expectContiguous(plan);
  });

  it("places the warm-up after the prepare and the cool-down after the last work", () => {
    const plan = compilePlan(settingsOf({ prepareS: 15, warmupS: 180, cooldownS: 120, moves: ["burpee"] }));
    expect(kinds(plan).slice(0, 3)).toEqual(["prepare", "warmup", "work"]);
    expect(plan.intervals[1]).toMatchObject({ kind: "warmup", startMs: 15_000, durationMs: 180_000, nextMove: "burpee" });
    const last = plan.intervals[plan.intervals.length - 1];
    expect(last).toMatchObject({ kind: "cooldown", durationMs: 120_000, nextMove: null, move: null });
    expect(plan.intervals[last.index - 1]).toMatchObject({ kind: "work", lastWork: true });
    expect(plan.totalMs).toBe(15_000 + 180_000 + 230_000 + 120_000);
    expectContiguous(plan);
  });

  it("starts directly with the first work without prepare or warm-up", () => {
    const plan = compilePlan(settingsOf({ prepareS: 0, moves: ["burpee"] }));
    expect(plan.intervals[0]).toMatchObject({ kind: "work", startMs: 0, round: 1 });
    expect(plan.totalMs).toBe(230_000);
  });

  it("announces the move of the next work during rests", () => {
    const plan = compilePlan(settingsOf({ format: "hiit", exerciseMode: "circuit", rounds: 3, moves: ["a", "b", "c"], prepareS: 0 }));
    expect(plan.intervals.map((interval) => [interval.kind, interval.move, interval.nextMove])).toEqual([
      ["work", "a", null],
      ["rest", null, "b"],
      ["work", "b", null],
      ["rest", null, "c"],
      ["work", "c", null],
    ]);
  });

  it("keeps working without moves (a work has no move then)", () => {
    const plan = compilePlan(settingsOf({ moves: [] }));
    expect(plan.intervals.filter((interval) => interval.kind === "work").every((interval) => interval.move === null)).toBe(true);
    expect(plan.totalMs).toBe(240_000);
  });

  it("sanitizes the settings first (a hand-made Tabata never gets other values)", () => {
    const raw = { ...defaultSettings(), workS: 45, restS: 0, rounds: 3, prepareS: Number.NaN } as HiitSettings;
    const plan = compilePlan(raw);
    expect(plan.totalMs).toBe(240_000);
    for (const interval of plan.intervals) {
      expect(Number.isFinite(interval.startMs)).toBe(true);
      expect(Number.isFinite(interval.durationMs)).toBe(true);
    }
  });

  it("compiles the largest allowed plan with contiguous integer intervals", () => {
    const plan = compilePlan(
      settingsOf({ format: "hiit", workS: 300, restS: 300, rounds: 50, blocks: 10, blockRestS: 600, warmupS: 300, cooldownS: 300 }),
    );
    expect(plan.plannedRounds).toBe(500);
    expectContiguous(plan);
  });
});

describe("moveFor", () => {
  const moves = ["a", "b", "c"];

  it("single: one move per block, modulo the number of moves", () => {
    const settings = { exerciseMode: "single" as const, moves, rounds: 8 };
    expect([1, 2, 3, 4, 5].map((block) => moveFor(settings, block, 1))).toEqual(["a", "b", "c", "a", "b"]);
    expect(moveFor(settings, 2, 7)).toBe("b");
  });

  it("alternate: two moves alternating inside a block", () => {
    const settings = { exerciseMode: "alternate" as const, moves: ["a", "b", "c", "d"], rounds: 4 };
    expect([1, 2, 3, 4].map((round) => moveFor(settings, 1, round))).toEqual(["a", "b", "a", "b"]);
    expect([1, 2, 3].map((round) => moveFor(settings, 2, round))).toEqual(["c", "d", "c"]);
    // Block 3 wraps around a list of 4 moves
    expect([1, 2].map((round) => moveFor(settings, 3, round))).toEqual(["a", "b"]);
    // Robust to a list that became shorter after an edit
    expect([1, 2].map((round) => moveFor({ exerciseMode: "alternate", moves: ["a", "b", "c"], rounds: 4 }, 2, round))).toEqual(["c", "a"]);
  });

  it("alternate with one round per block: one move per block, nothing left unused", () => {
    const settings = { exerciseMode: "alternate" as const, moves: ["a", "b", "c"], rounds: 1 };
    expect([1, 2, 3].map((block) => moveFor(settings, block, 1))).toEqual(["a", "b", "c"]);
  });

  it("circuit: the moves cycle over the rounds and go on from one block to the next", () => {
    const settings = { exerciseMode: "circuit" as const, moves, rounds: 3 };
    expect([1, 2, 3].map((round) => moveFor(settings, 1, round))).toEqual(["a", "b", "c"]);
    expect([1, 2, 3].map((round) => moveFor(settings, 4, round))).toEqual(["a", "b", "c"]);
    const five = { ...settings, rounds: 5 };
    expect([1, 2, 3, 4, 5].map((round) => moveFor(five, 1, round))).toEqual(["a", "b", "c", "a", "b"]);
    expect(moveFor(five, 2, 1)).toBe("c");
  });

  it("circuit: never the same move twice in a row across blocks (7 rounds of a 6-move circuit)", () => {
    const settings = settingsOf({ format: "hiit", exerciseMode: "circuit", rounds: 7, blocks: 3, blockRestS: 0, moves: ["a", "b", "c", "d", "e", "f"] });
    const works = compilePlan(settings).intervals.filter((interval) => interval.kind === "work");
    expect(works).toHaveLength(21);
    for (let i = 1; i < works.length; i++) expect(works[i].move).not.toBe(works[i - 1].move);
  });

  it("returns null without moves or for an invalid position", () => {
    expect(moveFor({ exerciseMode: "single", moves: [], rounds: 8 }, 1, 1)).toBeNull();
    expect(moveFor({ exerciseMode: "single", moves, rounds: 8 }, 0, 1)).toBeNull();
    expect(moveFor({ exerciseMode: "circuit", moves, rounds: 8 }, 1, 0)).toBeNull();
    expect(moveFor({ exerciseMode: "circuit", moves, rounds: 8 }, 1.5, 1)).toBeNull();
    expect(moveFor({ exerciseMode: "circuit", moves, rounds: 8 }, Number.NaN, 1)).toBeNull();
  });

  it("is what the compiled plan uses for every work", () => {
    const settings = settingsOf({ format: "hiit", exerciseMode: "alternate", rounds: 5, blocks: 3, moves: ["a", "b", "c", "d", "e"] });
    for (const interval of compilePlan(settings).intervals) {
      if (interval.kind !== "work") continue;
      expect(interval.move).toBe(moveFor(settings, interval.block!, interval.round!));
    }
  });
});
