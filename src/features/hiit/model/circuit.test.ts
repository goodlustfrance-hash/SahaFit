import { describe, expect, it } from "vitest";

import { getHiitMove, HIIT_MOVES, type HiitMove } from "./hiit-moves";
import { adaptMoves, eligibleMoves, generateMoves, isMoveAllowed, moveCountFor, swapCandidates, type CircuitSettings } from "./circuit";

import type { ExerciseMode, HiitEquipment, HiitLevel, HiitSettings } from "./types";

const LEVELS: HiitLevel[] = ["beginner", "intermediate", "advanced"];
const EQUIPMENT_SETS: HiitEquipment[][] = [[], ["rope"], ["kettlebell"], ["rope", "kettlebell"]];
const SEEDS = Array.from({ length: 51 }, (_, i) => i);

const base: CircuitSettings = {
  level: "intermediate",
  equipment: [],
  lowImpact: false,
  exerciseMode: "single",
  blocks: 4,
  rounds: 8,
};

const move = (key: string): HiitMove => {
  const found = getHiitMove(key);
  if (!found) throw new Error(`unknown move ${key}`);
  return found;
};

/** Every settings shape the generator can meet: filters × modes × block or round counts. */
function* allSettings(): Generator<CircuitSettings> {
  for (const level of LEVELS) {
    for (const equipment of EQUIPMENT_SETS) {
      for (const lowImpact of [false, true]) {
        for (const exerciseMode of ["single", "alternate"] as ExerciseMode[]) {
          for (let blocks = 1; blocks <= 10; blocks++) yield { level, equipment, lowImpact, exerciseMode, blocks, rounds: 8 };
        }
        for (const rounds of [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 50]) {
          yield { level, equipment, lowImpact, exerciseMode: "circuit", blocks: 3, rounds };
        }
      }
    }
  }
}

describe("eligibleMoves", () => {
  it("respects level, equipment and low impact for every combination", () => {
    for (const level of LEVELS) {
      for (const equipment of EQUIPMENT_SETS) {
        for (const lowImpact of [false, true]) {
          const pool = eligibleMoves({ level, equipment, lowImpact });
          for (const m of pool) {
            expect(m.levels).toContain(level);
            expect(m.equipment === "bodyweight" || equipment.includes(m.equipment)).toBe(true);
            if (lowImpact) expect(m.impact).toBe("low");
          }
          // Nothing allowed is left out
          const expected = HIIT_MOVES.filter(
            (m) =>
              m.levels.includes(level) &&
              (m.equipment === "bodyweight" || equipment.includes(m.equipment)) &&
              !(lowImpact && m.impact === "high"),
          );
          expect(pool.map((m) => m.key)).toEqual(expected.map((m) => m.key));
          // Enough moves to mix every body area, even in the smallest pool (beginner, bodyweight, low impact)
          expect(pool.length).toBeGreaterThanOrEqual(8);
          expect(new Set(pool.map((m) => m.area))).toEqual(new Set(["lower", "upper", "core", "full"]));
        }
      }
    }
  });

  it("never gives advanced-only moves to beginners nor jumps in low impact", () => {
    const beginner = eligibleMoves({ level: "beginner", equipment: ["rope", "kettlebell"], lowImpact: false });
    expect(beginner.map((m) => m.key)).not.toContain("tuck_jump");
    expect(beginner.map((m) => m.key)).not.toContain("plyo_pushup");
    expect(beginner.map((m) => m.key)).not.toContain("burpee");
    const quiet = eligibleMoves({ level: "advanced", equipment: ["rope"], lowImpact: true });
    expect(quiet.map((m) => m.key)).not.toContain("jump_rope");
    expect(quiet.map((m) => m.key)).not.toContain("jumping_jack");
  });

  it("does not throw on corrupted settings", () => {
    const corrupted = { level: "expert", equipment: "kettlebell", lowImpact: "yes" } as unknown as CircuitSettings;
    const pool = eligibleMoves(corrupted);
    // Unknown level: the safest one (beginner); equipment that is not a list: none; lowImpact must be true to filter
    expect(pool.map((m) => m.key)).toEqual(eligibleMoves({ level: "beginner", equipment: [], lowImpact: false }).map((m) => m.key));
    expect(isMoveAllowed(move("kb_swing"), { level: "beginner", equipment: ["bag" as HiitEquipment], lowImpact: false })).toBe(false);
  });
});

describe("moveCountFor", () => {
  it("reads one move per block, two per block, or the circuit length", () => {
    expect(moveCountFor({ exerciseMode: "single", blocks: 4, rounds: 8 })).toBe(4);
    expect(moveCountFor({ exerciseMode: "alternate", blocks: 3, rounds: 8 })).toBe(6);
    expect(moveCountFor({ exerciseMode: "alternate", blocks: 10, rounds: 8 })).toBe(20);
    // One round per block: nothing to alternate, one move per block
    expect(moveCountFor({ exerciseMode: "alternate", blocks: 3, rounds: 1 })).toBe(3);
    expect(moveCountFor({ exerciseMode: "circuit", blocks: 3, rounds: 8 })).toBe(6);
    expect(moveCountFor({ exerciseMode: "circuit", blocks: 3, rounds: 4 })).toBe(4);
    expect(moveCountFor({ exerciseMode: "circuit", blocks: 3, rounds: 2 })).toBe(2);
    expect(moveCountFor({ exerciseMode: "circuit", blocks: 3, rounds: 1 })).toBe(1);
  });

  it("stays a small positive integer on corrupted numbers", () => {
    expect(moveCountFor({ exerciseMode: "single", blocks: Number.NaN, rounds: 8 })).toBe(1);
    expect(moveCountFor({ exerciseMode: "single", blocks: -3, rounds: 8 })).toBe(1);
    expect(moveCountFor({ exerciseMode: "single", blocks: 2.7, rounds: 8 })).toBe(2);
    expect(moveCountFor({ exerciseMode: "alternate", blocks: 1e9, rounds: 8 })).toBe(20);
    expect(moveCountFor({ exerciseMode: "circuit", blocks: 1, rounds: Number.POSITIVE_INFINITY })).toBe(1);
    expect(moveCountFor({ exerciseMode: "bogus" as ExerciseMode, blocks: 3, rounds: 8 })).toBe(3);
  });
});

describe("generateMoves", () => {
  it("respects every filter, the count, the no-repeat rule and the selected equipment for every combination and seeds 0..50", () => {
    // Violations are collected and compared once: tens of thousands of expect() calls would take most of the test time
    const violations: string[] = [];
    let lists = 0;
    for (const settings of allSettings()) {
      const count = moveCountFor(settings);
      const wanted = [...new Set(eligibleMoves(settings).map((m) => m.equipment))].filter((e) => e !== "bodyweight");
      for (const seed of SEEDS) {
        const keys = generateMoves(settings, seed);
        const where = `${JSON.stringify(settings)} seed ${seed}: ${keys.join(",")}`;
        lists++;
        if (keys.length !== count) violations.push(`length ${where}`);
        const moves = keys.map((key) => getHiitMove(key));
        for (const m of moves) {
          if (!m) violations.push(`unknown key ${where}`);
          else if (!m.levels.includes(settings.level)) violations.push(`level ${m.key} ${where}`);
          else if (m.equipment !== "bodyweight" && !settings.equipment.includes(m.equipment))
            violations.push(`equipment ${m.key} ${where}`);
          else if (settings.lowImpact && m.impact !== "low") violations.push(`impact ${m.key} ${where}`);
        }
        for (let i = 1; i < keys.length; i++) if (keys[i] === keys[i - 1]) violations.push(`repeat ${where}`);
        // A circuit wraps: its last move is followed by the first one
        if (settings.exerciseMode === "circuit" && keys.length > 2 && keys[keys.length - 1] === keys[0]) violations.push(`wrap ${where}`);
        if (count >= wanted.length) {
          for (const equipment of wanted) {
            if (!moves.some((m) => m?.equipment === equipment)) violations.push(`unused ${equipment} ${where}`);
          }
        }
      }
    }
    expect(violations.slice(0, 5)).toEqual([]);
    expect(lists).toBeGreaterThan(37_000);
  });

  it("mixes body areas and does not reuse a move while the pool allows it", () => {
    const violations: string[] = [];
    for (const settings of allSettings()) {
      if (moveCountFor(settings) > 8) continue;
      for (const seed of SEEDS) {
        const moves = generateMoves(settings, seed).map(move);
        const where = `${JSON.stringify(settings)} seed ${seed}: ${moves.map((m) => m.key).join(",")}`;
        for (let i = 1; i < moves.length; i++) if (moves[i].area === moves[i - 1].area) violations.push(`area ${where}`);
        if (new Set(moves.map((m) => m.key)).size !== moves.length) violations.push(`reuse ${where}`);
      }
    }
    expect(violations.slice(0, 5)).toEqual([]);
  });

  it("uses the selected equipment", () => {
    for (const level of LEVELS) {
      for (const seed of SEEDS) {
        const withBell = generateMoves({ ...base, level, equipment: ["kettlebell"], blocks: 3 }, seed).map(move);
        expect(withBell.some((m) => m.equipment === "kettlebell")).toBe(true);
        const withBoth = generateMoves({ ...base, level, equipment: ["rope", "kettlebell"], blocks: 4 }, seed).map(move);
        expect(withBoth.some((m) => m.equipment === "kettlebell")).toBe(true);
        expect(withBoth.some((m) => m.equipment === "rope")).toBe(true);
      }
    }
  });

  it("is deterministic for a seed and varies between seeds", () => {
    const settings: CircuitSettings = { ...base, exerciseMode: "circuit", rounds: 8 };
    expect(generateMoves(settings, 7)).toEqual(generateMoves(settings, 7));
    const distinct = new Set(SEEDS.map((seed) => generateMoves(settings, seed).join(",")));
    expect(distinct.size).toBeGreaterThan(20);
  });

  it("accepts any seed", () => {
    for (const seed of [Number.NaN, Number.POSITIVE_INFINITY, -1, 1.5, 2 ** 40, Number.MAX_SAFE_INTEGER]) {
      const keys = generateMoves(base, seed);
      expect(keys).toHaveLength(4);
      for (const key of keys) expect(getHiitMove(key)).toBeDefined();
    }
  });
});

describe("swapCandidates", () => {
  const settings: CircuitSettings & Pick<HiitSettings, "moves"> = {
    ...base,
    exerciseMode: "circuit",
    rounds: 8,
    moves: ["burpee", "squat", "plank", "pushup"],
  };

  it("proposes allowed moves, never the current one nor its neighbours", () => {
    const candidates = swapCandidates(settings, 1);
    expect(candidates).not.toContain("squat");
    expect(candidates).not.toContain("burpee");
    expect(candidates).not.toContain("plank");
    for (const key of candidates) expect(isMoveAllowed(move(key), settings)).toBe(true);
    expect(candidates.length).toBeGreaterThan(5);
  });

  it("lists the same body area first", () => {
    const candidates = swapCandidates(settings, 1).map(move);
    const firstOther = candidates.findIndex((m) => m.area !== "lower");
    expect(firstOther).toBeGreaterThan(0);
    expect(candidates.slice(firstOther).every((m) => m.area !== "lower")).toBe(true);
  });

  it("treats the first and last moves of a circuit as neighbours", () => {
    expect(swapCandidates(settings, 0)).not.toContain("pushup");
    expect(swapCandidates(settings, 3)).not.toContain("burpee");
    // Single mode: block 1 and block 4 are not next to each other
    expect(swapCandidates({ ...settings, exerciseMode: "single" }, 0)).toContain("pushup");
  });

  it("respects low impact and level, and never throws", () => {
    for (const key of swapCandidates({ ...settings, lowImpact: true, level: "beginner" }, 2)) {
      expect(move(key).impact).toBe("low");
      expect(move(key).levels).toContain("beginner");
    }
    expect(swapCandidates({ ...settings, moves: [] }, 0).length).toBeGreaterThan(0);
    expect(swapCandidates({ ...settings, moves: ["unknown_move"] }, 5).length).toBeGreaterThan(0);
    expect(() => swapCandidates({ ...settings, moves: null as unknown as string[] }, 0)).not.toThrow();
  });
});

describe("adaptMoves", () => {
  it("keeps allowed moves and replaces jumps by their low-impact alternative", () => {
    const settings = { ...base, lowImpact: true, blocks: 3, moves: ["burpee", "plank", "jump_squat"] };
    expect(adaptMoves(settings, 1)).toEqual(["step_back_burpee", "plank", "squat"]);
  });

  it("keeps a list that already fits", () => {
    const moves = ["burpee", "plank", "jump_squat", "pushup"];
    expect(adaptMoves({ ...base, moves }, 3)).toEqual(moves);
  });

  it("cuts or extends the list to the count of the exercise mode", () => {
    expect(adaptMoves({ ...base, blocks: 2, moves: ["burpee", "plank", "squat"] }, 1)).toEqual(["burpee", "plank"]);
    const extended = adaptMoves({ ...base, exerciseMode: "alternate", blocks: 3, moves: ["burpee", "plank"] }, 1);
    expect(extended).toHaveLength(6);
    expect(extended.slice(0, 2)).toEqual(["burpee", "plank"]);
  });

  it("always returns an allowed list without repetition in a row", () => {
    for (const settings of allSettings()) {
      for (const seed of [0, 1, 2]) {
        const previous = generateMoves({ ...settings, level: "advanced", equipment: ["rope", "kettlebell"], lowImpact: false }, seed);
        const keys = adaptMoves({ ...settings, moves: [...previous, "unknown_move", "burpee", "burpee"] }, seed);
        expect(keys).toHaveLength(moveCountFor(settings));
        for (const key of keys) expect(isMoveAllowed(move(key), settings)).toBe(true);
        for (let i = 1; i < keys.length; i++) expect(keys[i]).not.toBe(keys[i - 1]);
        if (settings.exerciseMode === "circuit" && keys.length > 2) expect(keys[keys.length - 1]).not.toBe(keys[0]);
      }
    }
  });

  it("repairs repetitions and unknown keys", () => {
    const keys = adaptMoves({ ...base, blocks: 4, moves: ["plank", "plank", "nope", "squat"] }, 5);
    expect(keys[0]).toBe("plank");
    expect(keys[1]).not.toBe("plank");
    expect(keys[3]).toBe("squat");
    expect(keys[2]).not.toBe("squat");
    expect(getHiitMove(keys[2])).toBeDefined();
  });
});
