/**
 * Circuit generator: which moves a session proposes, in which order, and what a move can be swapped with.
 *
 * Deterministic for a seed (mulberry32), so "regenerate" is just a new seed and a test can replay any list. Hard rules: only
 * moves the settings allow (level, equipment, low impact), never the same move twice in a row (including the wrap of a circuit).
 * Every selected equipment (rope, kettlebell) that has an allowed move is used at least once when the list has room for it.
 * Soft preference: alternate the body areas (lower / upper / core / full) and do not reuse a move while others are left.
 * Content choices are SahaFit's development team's, not yet validated by a coach.
 */
import { getHiitMove, HIIT_MOVES, type HiitMove, type HiitMoveArea, type HiitMoveEquipment } from "./hiit-moves";

import type { ExerciseMode, HiitEquipment, HiitLevel, HiitSettings } from "./types";

/** What decides whether a move can be proposed. */
export type MoveFilter = Pick<HiitSettings, "level" | "equipment" | "lowImpact">;
/** What decides how many moves a session needs. */
export type MoveCountSettings = Pick<HiitSettings, "exerciseMode" | "blocks" | "rounds">;
export type CircuitSettings = MoveFilter & MoveCountSettings;

const LEVELS: readonly HiitLevel[] = ["beginner", "intermediate", "advanced"];
const EQUIPMENT: readonly HiitEquipment[] = ["rope", "kettlebell"];
/** A circuit cycles over at most 6 moves: more would be hard to remember and to announce. */
const CIRCUIT_MAX_MOVES = 6;
/**
 * Safety cap on the list length. Sanitized settings never reach it (10 blocks in alternate mode = 20 moves); it only keeps
 * corrupted numbers from building a huge list. The plan reads moves modulo their count, so a shorter list stays valid.
 */
const MAX_MOVES = 20;

// Scores of a candidate (lowest wins). The gaps set the priorities: a repeated neighbour only when nothing else exists, then
// avoid the same area next to each other, then prefer unused moves, then balance the areas; the noise only breaks near-ties.
// Selected equipment gets a light preference, which becomes a must when the last free slots are needed to use it at all
// (one slot early first, so the area rule can still be kept; on the very last slots, over the area rule).
const REPEAT_PENALTY = 1000;
const MUST_USE_EQUIPMENT_BONUS = 500;
const SAME_AREA_PENALTY = 100;
const SHOULD_USE_EQUIPMENT_BONUS = 50;
const REUSE_PENALTY = 10;
const AREA_BALANCE_PENALTY = 3;
const NEW_EQUIPMENT_BONUS = 2;
const EQUIPMENT_BONUS = 0.5;
/** Advanced level: moves also proposed to beginners (step jacks, squats…) come after the harder ones of the same area. */
const EASY_MOVE_PENALTY = 2;
const NOISE = 2;

/** Small, fast, well-distributed 32-bit PRNG: the same seed always gives the same list. */
const mulberry32 = (seed: number) => {
  let state = (Number.isFinite(seed) ? Math.trunc(seed) : 0) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// The settings are sanitized upstream; these guards only make sure a corrupted value can never throw here.
const levelOf = (filter: MoveFilter): HiitLevel => (LEVELS.includes(filter.level) ? filter.level : "beginner");
const equipmentOf = (filter: MoveFilter): HiitEquipment[] =>
  Array.isArray(filter.equipment) ? filter.equipment.filter((item) => EQUIPMENT.includes(item)) : [];
const modeOf = (settings: MoveCountSettings): ExerciseMode =>
  settings.exerciseMode === "alternate" || settings.exerciseMode === "circuit" ? settings.exerciseMode : "single";
const countOf = (value: number) => (Number.isFinite(value) ? Math.max(1, Math.floor(value)) : 1);

/** Whether the settings allow this move (level, equipment, low impact). */
export const isMoveAllowed = (move: HiitMove, filter: MoveFilter): boolean =>
  move.levels.includes(levelOf(filter)) &&
  (move.equipment === "bodyweight" || equipmentOf(filter).includes(move.equipment)) &&
  !(filter.lowImpact === true && move.impact === "high");

/** Every move the settings allow, in catalog order. */
export const eligibleMoves = (filter: MoveFilter): HiitMove[] => HIIT_MOVES.filter((move) => isMoveAllowed(move, filter));

/**
 * How many moves the exercise mode reads: one per block (single), two per block (alternate; one with a single round per
 * block, since nothing alternates then), or the circuit: min(rounds, 6), never more than the rounds so every move is done
 * at least once per block.
 */
export const moveCountFor = (settings: MoveCountSettings): number => {
  const mode = modeOf(settings);
  const blocks = countOf(settings.blocks);
  const rounds = countOf(settings.rounds);
  const count = mode === "single" ? blocks : mode === "alternate" ? Math.min(2, rounds) * blocks : Math.min(rounds, CIRCUIT_MAX_MOVES);
  return Math.min(count, MAX_MOVES);
};

interface PickContext {
  previous: HiitMove | null;
  /** The move that will follow (adapting a list, or the first move when a circuit wraps). */
  next: HiitMove | null;
  used: Map<string, number>;
  areaUsed: Map<HiitMoveArea, number>;
  equipmentUsed: Set<HiitMoveEquipment>;
  /** Selected equipment that has allowed moves, with the areas of those moves (generation only: an adapted list keeps the
   *  user's choices). */
  wanted: Map<HiitMoveEquipment, Set<HiitMoveArea>>;
  /** Slots left to fill, the current one included. */
  remaining: number;
  /** Advanced level: prefer the moves that are not also proposed to beginners. */
  preferHard: boolean;
}

const newContext = (filter: MoveFilter, wanted: PickContext["wanted"] = new Map()): PickContext => ({
  previous: null,
  next: null,
  used: new Map(),
  areaUsed: new Map(),
  equipmentUsed: new Set(),
  wanted,
  remaining: Infinity,
  preferHard: levelOf(filter) === "advanced",
});

const markUsed = (context: PickContext, move: HiitMove) => {
  context.used.set(move.key, (context.used.get(move.key) ?? 0) + 1);
  context.areaUsed.set(move.area, (context.areaUsed.get(move.area) ?? 0) + 1);
  context.equipmentUsed.add(move.equipment);
};

/** Score change (negative = preferred) that makes sure every wanted equipment gets used while the list has room for it. */
const equipmentScore = (move: HiitMove, context: PickContext) => {
  const pending = [...context.wanted.keys()].filter((item) => !context.equipmentUsed.has(item));
  let score = 0;
  if (move.equipment !== "bodyweight") {
    if (!pending.includes(move.equipment)) score -= EQUIPMENT_BONUS;
    else if (context.remaining <= pending.length) score -= MUST_USE_EQUIPMENT_BONUS;
    else if (context.remaining <= pending.length + 1) score -= SHOULD_USE_EQUIPMENT_BONUS;
    else score -= NEW_EQUIPMENT_BONUS;
  }
  // Look one slot ahead: when the next slot is forced to another equipment whose moves are all of this move's area, taking
  // this move now would put two moves of the same area side by side
  const pendingAfter = pending.filter((item) => item !== move.equipment);
  if (context.remaining > 1 && context.remaining - 1 <= pendingAfter.length) {
    for (const item of pendingAfter) {
      const areas = context.wanted.get(item);
      if (areas?.size === 1 && areas.has(move.area)) score += SAME_AREA_PENALTY;
    }
  }
  return score;
};

/** Best candidate of a non-empty pool. The random draw is made for every candidate so the result only depends on the seed. */
const pick = (pool: readonly HiitMove[], context: PickContext, random: () => number): HiitMove => {
  let best = pool[0];
  let bestScore = Infinity;
  for (const move of pool) {
    let score = random() * NOISE;
    for (const neighbour of [context.previous, context.next]) {
      if (!neighbour) continue;
      if (neighbour.key === move.key) score += REPEAT_PENALTY;
      if (neighbour.area === move.area) score += SAME_AREA_PENALTY;
    }
    score += (context.used.get(move.key) ?? 0) * REUSE_PENALTY;
    score += (context.areaUsed.get(move.area) ?? 0) * AREA_BALANCE_PENALTY;
    // Someone who selects a kettlebell or a rope expects to use it
    score += equipmentScore(move, context);
    if (context.preferHard && move.levels.includes("beginner")) score += EASY_MOVE_PENALTY;
    if (score < bestScore) {
      best = move;
      bestScore = score;
    }
  }
  return best;
};

/**
 * Proposes the moves of a session: `moveCountFor(settings)` keys, deterministic for a seed. Empty only when no move is allowed
 * (never the case with sanitized settings: bodyweight moves exist for every level, with or without impact).
 */
export const generateMoves = (settings: CircuitSettings, seed: number): string[] => {
  const pool = eligibleMoves(settings);
  const count = moveCountFor(settings);
  if (pool.length === 0) return [];

  const random = mulberry32(seed);
  const wraps = modeOf(settings) === "circuit";
  const wanted: PickContext["wanted"] = new Map();
  for (const move of pool) {
    if (move.equipment !== "bodyweight") wanted.set(move.equipment, (wanted.get(move.equipment) ?? new Set()).add(move.area));
  }
  const context = newContext(settings, wanted);
  const result: HiitMove[] = [];
  for (let i = 0; i < count; i++) {
    context.previous = result[i - 1] ?? null;
    // The last move of a circuit is followed by the first one again
    context.next = wraps && i === count - 1 && count > 2 ? result[0] : null;
    context.remaining = count - i;
    const move = pick(pool, context, random);
    result.push(move);
    markUsed(context, move);
  }
  return result.map((move) => move.key);
};

/** Keys next to position `index` in the order the session reads the list (a circuit wraps). */
const neighboursOf = (moves: readonly string[], index: number, mode: ExerciseMode): string[] => {
  const keys = [moves[index - 1], moves[index + 1]];
  if (mode === "circuit" && moves.length > 2) {
    if (index === 0) keys.push(moves[moves.length - 1]);
    if (index === moves.length - 1) keys.push(moves[0]);
  }
  return keys.filter((key): key is string => typeof key === "string");
};

/**
 * Moves that can replace `settings.moves[index]`: allowed by the settings, not the current move and not one of its neighbours
 * (no repetition in a row). Same body area first, then moves not used elsewhere in the list, then catalog order.
 */
export const swapCandidates = (settings: CircuitSettings & Pick<HiitSettings, "moves">, index: number): string[] => {
  const moves = Array.isArray(settings.moves) ? settings.moves : [];
  const current = typeof moves[index] === "string" ? getHiitMove(moves[index]) : undefined;
  const excluded = new Set([...neighboursOf(moves, index, modeOf(settings)), ...(current ? [current.key] : [])]);
  const usedElsewhere = new Set(moves.filter((_, i) => i !== index));
  const rank = (move: HiitMove) => (current && move.area === current.area ? 0 : 2) + (usedElsewhere.has(move.key) ? 1 : 0);
  return eligibleMoves(settings)
    .filter((move) => !excluded.has(move.key))
    .map((move, order) => ({ move, order, rank: rank(move) }))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map(({ move }) => move.key);
};

/**
 * Makes an existing list fit new settings without throwing away the user's choices: allowed moves stay in place, a move that is
 * no longer allowed becomes its low-impact alternative when that one is allowed, otherwise a generated move; the list is cut or
 * extended to `moveCountFor(settings)`. Deterministic for a seed. Never two identical moves in a row.
 */
export const adaptMoves = (settings: CircuitSettings & Pick<HiitSettings, "moves">, seed: number): string[] => {
  const pool = eligibleMoves(settings);
  const count = moveCountFor(settings);
  if (pool.length === 0) return [];

  const allowed = (move: HiitMove | undefined): move is HiitMove => move !== undefined && isMoveAllowed(move, settings);
  const source = (Array.isArray(settings.moves) ? settings.moves : []).slice(0, count);
  const kept = source.map((key) => (typeof key === "string" ? getHiitMove(key) : undefined));

  const random = mulberry32(seed);
  const wraps = modeOf(settings) === "circuit";
  const context = newContext(settings);
  // Moves the user keeps count as used from the start, so the replacements prefer other moves
  for (const move of kept) if (allowed(move)) markUsed(context, move);

  const result: HiitMove[] = [];
  for (let i = 0; i < count; i++) {
    const previous = result[i - 1] ?? null;
    // The last move of a circuit is followed by the first one again
    const wrapFirst = wraps && i === count - 1 && count > 2 ? result[0] : null;
    const following = kept[i + 1];
    const next = allowed(following) ? following : wrapFirst;
    // A kept move only has to differ from what is already placed: of two identical neighbours, the first one stays
    const keepable = (move: HiitMove) => move.key !== previous?.key && move.key !== wrapFirst?.key;
    // A new move must not collide with the user's next move either
    const fits = (move: HiitMove) => keepable(move) && move.key !== next?.key;

    const original = kept[i];
    const alternative = original?.lowImpactAlt ? getHiitMove(original.lowImpactAlt) : undefined;
    let move: HiitMove;
    if (allowed(original) && keepable(original)) {
      move = original;
    } else if (allowed(alternative) && fits(alternative)) {
      move = alternative;
      markUsed(context, move);
    } else {
      context.previous = previous;
      context.next = next;
      move = pick(pool, context, random);
      markUsed(context, move);
    }
    result.push(move);
  }
  return result.map((move) => move.key);
};
