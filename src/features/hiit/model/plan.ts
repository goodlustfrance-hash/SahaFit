/**
 * Compiles settings into the timeline of a session: contiguous intervals in plan time (ms).
 *
 * prepare → warm-up → for each block: (work, rest) × rounds, where the last work of a block is followed by the block rest
 * instead of the round rest, and the last work of the session by nothing (then the cool-down, if any). A duration of 0
 * produces no interval, so every interval has durationMs > 0. Plan time only advances with active time: the timer derives
 * its position from it, it never counts down on its own.
 */
import { sanitizeSettings } from "./settings";

import type { CompiledPlan, HiitSettings, IntervalKind, PlanInterval } from "./types";

/** Positive modulo, so an index is always valid whatever the number of moves (robust to edits of the list). */
const wrap = (index: number, length: number) => ((index % length) + length) % length;

/**
 * Move of work interval (block, round), both 1-based, following the exercise mode:
 * - single: one move per block (block b → moves[b-1]);
 * - alternate: two moves alternating inside a block (block b, round r → moves[2(b-1) + (r-1) % 2]); with one round per
 *   block there is nothing to alternate: one move per block, like single (moveCountFor lists no move that never runs);
 * - circuit: the circuit goes on from one block to the next (work k of the session → moves[k % n]), so two works in a row
 *   are always neighbours in the list, which the generator keeps different (a circuit started again at every block put
 *   the same move twice in a row when rounds % n = 1, e.g. 7 rounds of 6 moves).
 * Always modulo the number of moves; null when there is no move or the position is not valid.
 */
export function moveFor(settings: Pick<HiitSettings, "exerciseMode" | "moves" | "rounds">, block: number, round: number): string | null {
  const moves = settings.moves;
  if (!Array.isArray(moves) || moves.length === 0) return null;
  if (!Number.isInteger(block) || !Number.isInteger(round) || block < 1 || round < 1) return null;
  const rounds = Number.isInteger(settings.rounds) && settings.rounds > 0 ? settings.rounds : 1;
  let index: number;
  switch (settings.exerciseMode) {
    case "alternate": {
      const stride = Math.min(2, rounds);
      index = stride * (block - 1) + ((round - 1) % stride);
      break;
    }
    case "circuit":
      index = (block - 1) * rounds + (round - 1);
      break;
    default:
      index = block - 1;
  }
  return moves[wrap(index, moves.length)] ?? null;
}

/** Compiles the plan. The settings are sanitized first, so a hand-made object can never produce NaN or a negative time. */
export function compilePlan(settings: HiitSettings): CompiledPlan {
  const s = sanitizeSettings(settings);
  const intervals: PlanInterval[] = [];
  let cursor = 0;

  const push = (kind: IntervalKind, durationS: number, fields: Partial<PlanInterval> = {}) => {
    if (durationS <= 0) return;
    const durationMs = durationS * 1000;
    intervals.push({
      index: intervals.length,
      kind,
      startMs: cursor,
      durationMs,
      block: null,
      round: null,
      move: null,
      nextMove: null,
      lastWork: false,
      ...fields,
    });
    cursor += durationMs;
  };

  push("prepare", s.prepareS);
  push("warmup", s.warmupS);
  for (let block = 1; block <= s.blocks; block++) {
    for (let round = 1; round <= s.rounds; round++) {
      push("work", s.workS, { block, round, move: moveFor(s, block, round) });
      if (round < s.rounds) push("rest", s.restS, { block, round });
      else if (block < s.blocks) push("block_rest", s.blockRestS, { block });
    }
  }
  push("cooldown", s.cooldownS);

  // Second pass, backwards: the move coming next (announced during prepare, warm-up and rests) and the very last work
  let upcoming: string | null = null;
  let lastWorkSeen = false;
  for (let i = intervals.length - 1; i >= 0; i--) {
    const interval = intervals[i];
    if (interval.kind === "work") {
      if (!lastWorkSeen) {
        interval.lastWork = true;
        lastWorkSeen = true;
      }
      upcoming = interval.move;
    } else if (interval.kind !== "cooldown") {
      interval.nextMove = upcoming;
    }
  }

  const plannedRounds = s.blocks * s.rounds;
  return {
    intervals,
    totalMs: cursor,
    workMs: plannedRounds * s.workS * 1000,
    plannedRounds,
    blocks: s.blocks,
  };
}
