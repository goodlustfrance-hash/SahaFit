/**
 * Calorie estimate of a HIIT / Tabata session.
 *
 * MET values come from the 2024 Adult Compendium of Physical Activities (Herrmann SD, Willis EA, Ainsworth BE et al.,
 * J Sport Health Sci 2024;13(1):6-12, doi:10.1016/j.jshs.2023.10.010), the update that supersedes the 2011 edition used by
 * the running module. Every row of MET_BY_CODE was checked on 2026-09-24 against the published tables on pacompendium.com
 * (pages /conditioning-exercise, /inactivity and /sports): code, value and wording copied from there.
 *
 * Each lived phase is estimated at its own MET, then summed:
 *   work               → MET of the move done (unknown move: GENERIC_WORK_MET, vigorous calisthenics 02020)
 *   rest, block rest   → REST_MET (standing quietly, 07040)
 *   warm-up, cool-down → LIGHT_MET (light calisthenics, 02024)
 *   prepare            → excluded: the countdown before the first interval is not exercise
 *   pauses             → excluded: the summary only reports lived plan time, a pause adds none
 * Formula shared with running (totalKcal / activeKcal): MET × 3.5 × kg / 200 × minutes, active = (MET − 1) × the same.
 *
 * Why it stays an estimate: Compendium METs are averages measured on whole bouts, not on 20 s sprints; the oxygen debt
 * repaid after the session (EPOC) and the elevated heart rate during rests are not modelled, so the rests at standing MET
 * make it conservative. It is an energy estimate, never a measure of fat lost. Only a real profile weight is used: without
 * one the estimate is unavailable (never a default weight).
 * The choice of rows per move is SahaFit's development team's, not yet validated by a coach.
 */

import type { HiitCalorieEstimate, IntervalKind } from "./types";

import { activeKcal, totalKcal } from "@/features/running/model/calories";

export const HIIT_CALORIE_MODEL: HiitCalorieEstimate["model"] = "compendium-hiit-v1";

/**
 * Rows of the 2024 Adult Compendium that the HIIT module may use, keyed by activity code.
 * Suggested use for the move catalog (a suggestion, the catalog owns the choice):
 *   burpees, mountain climbers, squat / tuck / split jumps, sprawls  → 02214 (the row names them and Tabata)
 *   jumping jacks, push-ups, star jumps, high knees, battling ropes  → 02020
 *   bodyweight squats and lunges                                     → 02057
 *   plank and slow core work                                         → 02024 (the row names the plank)
 *   low-impact variants (step jacks, standing knee drive)            → 02210
 *   jump rope: 15552 slow, 15551 moderate, 15550 fast, 02068 general
 *   two-hand or one-arm kettlebell swings                            → 02058; other kettlebell moves → 02040
 *   shadow boxing: no Compendium row; 15125 (simulated boxing round) is the closest, 15110 is a bag
 */
export const MET_BY_CODE = {
  // pacompendium.com/conditioning-exercise
  "02020": {
    met: 7.5,
    label: "Calisthenics (e.g., pushups, sit ups, pull-ups, jumping jacks, burpees, battling ropes), vigorous effort",
  },
  "02022": { met: 3.8, label: "Calisthenics (e.g., pushups, sit ups, pull-ups, lunges), moderate effort" },
  "02024": { met: 2.8, label: "Calisthenics (e.g., curl ups, abdominal crunches, plank), light effort" },
  "02030": { met: 3.5, label: "Calisthenics, light or moderate effort, general (e.g., back exercises), going up & down from floor" },
  "02032": { met: 6.0, label: "Circuit training, body weight exercises" },
  "02035": { met: 5.0, label: "Circuit training, moderate effort" },
  "02040": {
    met: 7.5,
    label: "Circuit training, including kettlebells, some aerobic movement with minimal rest, general, vigorous intensity",
  },
  "02057": { met: 6.5, label: "Body weight resistance exercises (e.g., squat, lunge, push-up, crunch), high intensity" },
  "02058": { met: 9.8, label: "Kettlebell swings" },
  "02068": { met: 11.0, label: "Rope skipping exercise, general" },
  "02101": { met: 2.3, label: "Stretching, mild" },
  "02210": { met: 7.0, label: "High intensity interval exercise, moderate effort" },
  "02214": { met: 11.0, label: "High intensity interval exercise, burpees, mountain climbers, squat jumps, Tabata, vigorous effort" },
  // pacompendium.com/inactivity
  "07040": { met: 1.3, label: "Standing quietly (standing in a line)" },
  // pacompendium.com/sports
  "15110": { met: 5.8, label: "Boxing, punching bag" },
  "15125": { met: 9.3, label: "Boxing, simulated boxing round, exercise" },
  "15457": { met: 7.3, label: "Kickboxing" },
  "15550": { met: 12.3, label: "Rope jumping, fast pace, 120-160 skips/min" },
  "15551": { met: 11.8, label: "Rope jumping, moderate pace, general, 100 to 120 skips/min, 2 foot skip, plain bounce" },
  "15552": { met: 8.3, label: "Rope jumping, slow pace, < 100 skips/min, 2 foot skip, rhythm bounce" },
} as const satisfies Record<string, { met: number; label: string }>;

export type CompendiumCode = keyof typeof MET_BY_CODE;

/** A MET value with the Compendium code it comes from (the shape of `HiitMove.met`). */
export interface MetRef {
  value: number;
  code: CompendiumCode;
}

/** Builds a MetRef from the verified table, so a value can never drift from its code. */
export function compendiumMet(code: CompendiumCode): MetRef {
  return { value: MET_BY_CODE[code].met, code };
}

/** Rest and block rest: standing quietly (07040, 1.3 MET), the same row as the running module's standing value. */
export const REST_MET: MetRef = compendiumMet("07040");
/** Warm-up and cool-down: light calisthenics (02024, 2.8 MET), the lower light row, so a gentle warm-up is not inflated. */
export const LIGHT_MET: MetRef = compendiumMet("02024");
/** Work on a move whose MET is unknown: vigorous calisthenics (02020, 7.5 MET), whose examples include jumping jacks and burpees. */
export const GENERIC_WORK_MET: MetRef = compendiumMet("02020");

/**
 * What the estimate needs from a session summary (HiitSummary fits as is): lived plan milliseconds per interval kind, and the
 * lived work milliseconds per move. Missing kinds count as 0.
 */
export interface HiitCalorieInput {
  perKind: Readonly<Partial<Record<IntervalKind, number>>>;
  perMove: ReadonlyArray<{ readonly move: string; readonly effortMs: number }>;
}

/** MET of a move key, null or undefined when unknown (the generic work MET is used then). */
export type MetForMove = (move: string) => number | null | undefined;

/** Durations from storage may be corrupted: anything not a finite positive number is treated as nothing lived. */
const livedMs = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

const usableWeight = (weightKg: unknown): number | null =>
  typeof weightKg === "number" && Number.isFinite(weightKg) && weightKg > 0 ? weightKg : null;

const unavailable = (reason: HiitCalorieEstimate["reason"]): HiitCalorieEstimate => ({
  status: "unavailable",
  reason,
  totalKcal: null,
  activeKcal: null,
  model: HIIT_CALORIE_MODEL,
});

/**
 * Estimates the energy of a HIIT session from the time actually lived in each phase.
 * Numbers are not rounded (the UI formats them). Unavailable, with null numbers, when the profile weight is missing or
 * invalid (`no_weight`, checked first because it is the lasting, actionable reason) or when no work was done (`no_effort`).
 */
export function estimateHiitCalories(
  input: HiitCalorieInput,
  metForMove: MetForMove,
  weightKg: number | null | undefined,
): HiitCalorieEstimate {
  const kg = usableWeight(weightKg);
  if (kg === null) return unavailable("no_weight");

  const phases: Array<{ met: number; ms: number }> = [];
  let attributedWorkMs = 0;
  for (const { move, effortMs } of input.perMove) {
    const ms = livedMs(effortMs);
    if (ms === 0) continue;
    const met = metForMove(move);
    attributedWorkMs += ms;
    phases.push({ met: typeof met === "number" && Number.isFinite(met) && met > 0 ? met : GENERIC_WORK_MET.value, ms });
  }
  // Work time the summary did not attribute to a move still counts (at the generic MET) rather than being dropped;
  // when the per-move total is larger, it is the more detailed source and is kept as is
  const unattributedWorkMs = livedMs(input.perKind.work) - attributedWorkMs;
  if (unattributedWorkMs > 0) phases.push({ met: GENERIC_WORK_MET.value, ms: unattributedWorkMs });
  if (attributedWorkMs + Math.max(unattributedWorkMs, 0) === 0) return unavailable("no_effort");

  phases.push({ met: REST_MET.value, ms: livedMs(input.perKind.rest) + livedMs(input.perKind.block_rest) });
  phases.push({ met: LIGHT_MET.value, ms: livedMs(input.perKind.warmup) + livedMs(input.perKind.cooldown) });

  let total = 0;
  let active = 0;
  for (const { met, ms } of phases) {
    total += totalKcal(met, kg, ms);
    active += activeKcal(met, kg, ms);
  }
  // Only absurd inputs (weights or durations near the float limit) can overflow; they must never reach the UI as Infinity
  if (!Number.isFinite(total) || !Number.isFinite(active)) return unavailable(null);
  return { status: "estimated", reason: null, totalKcal: total, activeKcal: active, model: HIIT_CALORIE_MODEL };
}
