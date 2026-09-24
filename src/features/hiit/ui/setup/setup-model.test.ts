import { describe, expect, it } from "vitest";

import { defaultSettings } from "../../model/settings";
import { getHiitMove } from "../../model/hiit-moves";
import { isMoveAllowed, moveCountFor, swapCandidates } from "../../model/circuit";
import {
  changeFormat,
  changeLevel,
  changeLowImpact,
  changeMode,
  changeOption,
  changePreset,
  changeTiming,
  hasFullMoveList,
  initialSettings,
  LONG_SESSION_MS,
  moveSlot,
  plannedTotals,
  regenerateMoves,
  swapMove,
  timingMemoryOf,
  toggleEquipment,
} from "./setup-model";

import type { HiitSettings } from "../../model/types";

const SEEDS = [0, 1, 7, 42, 1234, 99999];

/** Every invariant the setup promises: sanitized numbers, a full list of allowed moves, no move twice in a row. */
function expectConsistent(settings: HiitSettings) {
  expect(settings.moves).toHaveLength(moveCountFor(settings));
  expect(hasFullMoveList(settings)).toBe(true);
  for (const key of settings.moves) {
    const move = getHiitMove(key);
    expect(move).toBeDefined();
    expect(isMoveAllowed(move!, settings)).toBe(true);
  }
  for (let i = 1; i < settings.moves.length; i++) expect(settings.moves[i]).not.toBe(settings.moves[i - 1]);
  if (settings.format === "tabata") expect([settings.workS, settings.restS, settings.rounds]).toEqual([20, 10, 8]);
}

describe("initialSettings", () => {
  it("opens on one Tabata block with a generated move, and never trusts stored garbage", () => {
    for (const seed of SEEDS) {
      const fresh = initialSettings(null, seed);
      expect(fresh.format).toBe("tabata");
      expectConsistent(fresh);
      expectConsistent(initialSettings({ format: "hiit", workS: Number.NaN, moves: ["constructor", "burpee", 42], blocks: 99 }, seed));
      expectConsistent(initialSettings("not settings", seed));
    }
  });

  it("keeps the stored moves that still fit", () => {
    const stored = { ...defaultSettings(), blocks: 2, moves: ["burpee", "squat"] };
    expect(initialSettings(stored, 3).moves).toEqual(["burpee", "squat"]);
  });
});

describe("format and presets", () => {
  it("forces 20/10/8 in Tabata and gives HIIT its remembered timing back", () => {
    const hiit = changePreset(initialSettings(null, 1), "intense", 2);
    expect(hiit).toMatchObject({ format: "hiit", workS: 40, restS: 20, rounds: 10, exerciseMode: "circuit" });
    expectConsistent(hiit);
    const memory = timingMemoryOf(hiit);
    const tabata = changeFormat(hiit, "tabata", memory, 3);
    expect(tabata).toMatchObject({ format: "tabata", workS: 20, restS: 10, rounds: 8, exerciseMode: "single" });
    expectConsistent(tabata);
    expect(timingMemoryOf(tabata, memory)).toBe(memory);
    const back = changeFormat(tabata, "hiit", memory, 4);
    expect(back).toMatchObject({ format: "hiit", workS: 40, restS: 20, rounds: 10 });
    expectConsistent(back);
    // Same format: nothing changes
    expect(changeFormat(back, "hiit", memory, 5)).toBe(back);
  });

  it("starts HIIT on the classic preset when there is no HIIT timing to remember", () => {
    const tabata = initialSettings(null, 1);
    const hiit = changeFormat(tabata, "hiit", timingMemoryOf(tabata), 2);
    expect(hiit).toMatchObject({ workS: 30, restS: 30, rounds: 10, blocks: 1 });
  });

  it("clamps Tabata blocks and block rest to the Tabata ranges", () => {
    const hiit = changeTiming(changeTiming(changePreset(initialSettings(null, 1), "classic", 1), "blocks", 10, 1), "blockRestS", 0, 1);
    const tabata = changeFormat(hiit, "tabata", timingMemoryOf(hiit), 2);
    expect(tabata.blocks).toBe(6);
    expect(tabata.blockRestS).toBe(30);
    expectConsistent(tabata);
  });
});

describe("timing, level, equipment, impact and mode keep the move list consistent", () => {
  it("resizes the list with the blocks and the circuit rounds", () => {
    for (const seed of SEEDS) {
      let settings = changeTiming(initialSettings(null, seed), "blocks", 4, seed);
      expect(settings.moves).toHaveLength(4);
      expectConsistent(settings);
      settings = changeMode(settings, "alternate", seed);
      expect(settings.moves).toHaveLength(8);
      expectConsistent(settings);
      settings = changePreset(settings, "classic", seed);
      settings = changeMode(settings, "circuit", seed);
      settings = changeTiming(settings, "rounds", 3, seed);
      expect(settings.moves).toHaveLength(3);
      expectConsistent(settings);
      // Out of range and invalid values are clamped or ignored, never stored as is
      expect(changeTiming(settings, "workS", 5000, seed).workS).toBe(300);
      expect(changeTiming(settings, "rounds", Number.NaN, seed)).toBe(settings);
    }
  });

  it("drops what the filters no longer allow, keeping the rest in place", () => {
    for (const seed of SEEDS) {
      let settings = toggleEquipment(changeTiming(initialSettings(null, seed), "blocks", 6, seed), "kettlebell", seed);
      expectConsistent(settings);
      expect(settings.moves.some((key) => getHiitMove(key)?.equipment === "kettlebell")).toBe(true);
      settings = toggleEquipment(settings, "kettlebell", seed);
      expect(settings.moves.every((key) => getHiitMove(key)?.equipment === "bodyweight")).toBe(true);
      expectConsistent(settings);
      settings = changeLowImpact(settings, true, seed);
      expect(settings.moves.every((key) => getHiitMove(key)?.impact === "low")).toBe(true);
      expectConsistent(settings);
      settings = changeLevel(settings, "beginner", seed);
      expectConsistent(settings);
    }
  });

  it("gives a beginner the 3 min warm-up only while the warm-up is still the level default", () => {
    const intermediate = initialSettings(null, 1);
    expect(intermediate.warmupS).toBe(0);
    const beginner = changeLevel(intermediate, "beginner", 1);
    expect(beginner.warmupS).toBe(180);
    expect(changeLevel(beginner, "advanced", 1).warmupS).toBe(0);
    const picked = changeOption(intermediate, { warmupS: 300 });
    expect(changeLevel(picked, "beginner", 1).warmupS).toBe(300);
  });
});

describe("moves", () => {
  it("regenerates a different valid list when one exists", () => {
    const settings = changeTiming(initialSettings(null, 1), "blocks", 4, 1);
    const next = regenerateMoves(settings, 12345);
    expectConsistent(next);
    expect(next.moves.join()).not.toBe(settings.moves.join());
  });

  it("swaps only with a compatible candidate", () => {
    const settings = changeTiming(initialSettings(null, 1), "blocks", 3, 1);
    const [candidate] = swapCandidates(settings, 1);
    const swapped = swapMove(settings, 1, candidate);
    expect(swapped.moves[1]).toBe(candidate);
    expectConsistent(swapped);
    // The neighbour itself, or an unknown key, is refused
    expect(swapMove(settings, 1, settings.moves[0])).toBe(settings);
    expect(swapMove(settings, 1, "not_a_move")).toBe(settings);
  });

  it("labels each move with where the session uses it", () => {
    expect(moveSlot({ exerciseMode: "single", rounds: 8 }, 2)).toEqual({ kind: "block", block: 3 });
    expect(moveSlot({ exerciseMode: "alternate", rounds: 8 }, 3)).toEqual({ kind: "block_slot", block: 2, slot: 2 });
    expect(moveSlot({ exerciseMode: "alternate", rounds: 1 }, 2)).toEqual({ kind: "block", block: 3 });
    expect(moveSlot({ exerciseMode: "circuit", rounds: 8 }, 0)).toEqual({ kind: "circuit", position: 1 });
  });

  it("keeps the moves when only an option changes", () => {
    const settings = initialSettings(null, 1);
    const next = changeOption(settings, { prepareS: 7, sound: false });
    expect(next.moves).toBe(settings.moves);
    expect(next.prepareS).toBe(5);
    expect(next.sound).toBe(false);
  });
});

describe("plannedTotals", () => {
  it("matches the plan: Tabata 1 block with a 10 s countdown lasts 4:00, 2:40 of work", () => {
    const totals = plannedTotals(initialSettings(null, 1));
    expect(totals).toEqual({ totalMs: 240_000, workMs: 160_000, long: false });
  });

  it("flags sessions longer than 1 h 30 (a mis-tap on a stepper)", () => {
    let settings = changePreset(initialSettings(null, 1), "classic", 1);
    settings = changeTiming(settings, "rounds", 50, 1);
    settings = changeTiming(settings, "blocks", 3, 1);
    const totals = plannedTotals(settings);
    expect(totals.totalMs).toBeGreaterThan(LONG_SESSION_MS);
    expect(totals.long).toBe(true);
  });
});
