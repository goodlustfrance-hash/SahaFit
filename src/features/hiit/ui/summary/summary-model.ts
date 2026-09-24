/**
 * Pure rules of the HIIT summary: which calorie number (or which reason for "—") and which save sentence to show.
 * Nothing is invented: calories come from the estimate stored at the finish, or from the real profile weight read now;
 * without a weight they stay unavailable, with the reason the user can act on.
 */
import { MIN_SAVED_EFFORT_MS } from "../../model/workout-session";
import { HIIT_MET_BY_MOVE } from "../../model/hiit-moves";
import { estimateHiitCalories } from "../../model/calories";

import type { WeightStatus } from "@/features/running/ui/setup/use-setup-data";
import type { HiitSaveStatus } from "../../service/hiit-storage";
import type { HiitCalorieEstimate, HiitCatalogEntry, HiitSummary, MoveSetSummary } from "../../model/types";

const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

/** Work MET of a move key for the calorie model (null for an unknown move: the model uses its generic work MET). */
export const metForMove = (move: string): number | null => (hasOwn(HIIT_MET_BY_MOVE, move) ? HIIT_MET_BY_MOVE[move] : null);

/** Sets of a move done in full (the whole work interval lived). */
export const completedSets = (sets: readonly MoveSetSummary[]): number =>
  sets.filter((set) => set.plannedMs > 0 && set.doneMs >= set.plannedMs).length;

export type CalorieView =
  | {
      kind: "estimated";
      activeKcal: number;
      totalKcal: number;
      /** "saved": the estimate stored at the finish; "profile": computed now with the profile weight (then recorded). */
      source: "saved" | "profile";
      /** The weight used, only when computed now (the stored estimate never keeps the weight). */
      weightKg: number | null;
      /** The estimate to record in the HIIT history (profile source only). */
      record: HiitCalorieEstimate | null;
    }
  | { kind: "unavailable"; reason: "loading" | "guest" | "missing" | "error" | "no_effort" | "none" };

export interface ProfileWeightLike {
  status: WeightStatus;
  weightKg: number | null;
}

const usable = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Lived work time of a summary (work intervals, attributed to a move or not). */
function hasEffort(summary: HiitSummary): boolean {
  const work = summary.perKind.work;
  return (usable(work) && work > 0) || summary.perMove.some((move) => usable(move.effortMs) && move.effortMs > 0);
}

/**
 * The calories to show for a finished session: the stored estimate first; otherwise an estimate from the profile weight
 * available now; otherwise "—" with the reason (no effort first: no weight would change it).
 */
export function calorieView(summary: HiitSummary, stored: HiitCalorieEstimate | null, weight: ProfileWeightLike): CalorieView {
  if (stored?.status === "estimated" && usable(stored.activeKcal) && usable(stored.totalKcal)) {
    return { kind: "estimated", activeKcal: stored.activeKcal, totalKcal: stored.totalKcal, source: "saved", weightKg: null, record: null };
  }
  if (!hasEffort(summary)) return { kind: "unavailable", reason: "no_effort" };
  const known = (weight.status === "ready" || weight.status === "cached") && weight.weightKg !== null;
  if (!known) {
    if (weight.status === "loading") return { kind: "unavailable", reason: "loading" };
    if (weight.status === "guest") return { kind: "unavailable", reason: "guest" };
    if (weight.status === "error") return { kind: "unavailable", reason: "error" };
    return { kind: "unavailable", reason: "missing" };
  }
  const estimate = estimateHiitCalories(summary, metForMove, weight.weightKg);
  if (estimate.status !== "estimated" || !usable(estimate.activeKcal) || !usable(estimate.totalKcal)) {
    return { kind: "unavailable", reason: estimate.reason === "no_effort" ? "no_effort" : estimate.reason === "no_weight" ? "missing" : "none" };
  }
  return {
    kind: "estimated",
    activeKcal: estimate.activeKcal,
    totalKcal: estimate.totalKcal,
    source: "profile",
    weightKg: weight.weightKg,
    record: estimate,
  };
}

export type SaveMessage = "save_account" | "save_offline" | "save_guest" | "save_device" | "save_nothing" | "save_failed";

/**
 * The sentence about where the session is kept. While the account is not known yet (the auth session is still loading),
 * only what is sure is said ("kept on this device"): never "sign in" to a user who may be signed in.
 */
export function saveMessage(status: HiitSaveStatus, context: { signedIn: boolean; online: boolean; ownerKnown?: boolean }): SaveMessage {
  if (status === "failed") return "save_failed";
  if (status === "nothing_to_save") return "save_nothing";
  if (context.ownerKnown === false) return "save_device";
  if (!context.signedIn) return "save_guest";
  return context.online ? "save_account" : "save_offline";
}

/**
 * Moves done (at least one saved set) that are not saved as exercises (no exercise id in the catalog snapshot of the
 * session): their time counts in the session duration only.
 */
export function movesNotSaved(summary: HiitSummary, catalog: Record<string, HiitCatalogEntry>): string[] {
  return summary.perMove
    .filter((move) => move.sets.some((set) => set.doneMs >= MIN_SAVED_EFFORT_MS))
    .filter((move) => !(hasOwn(catalog, move.move) && catalog[move.move].exerciseId))
    .map((move) => move.move);
}

/**
 * Why the moves of movesNotSaved were left out. "missing" only when the exercise library, read now, confirms that none
 * of them has an exercise row. Otherwise the cause is not known for sure ("not_linked"): the library could not be read
 * (now, and maybe at the start too), or a move has a row today (the lookup failed at the start, or the row was added
 * since). Never claims a move is missing from a library that could not be read.
 */
export function notSavedReason(moves: readonly string[], library: Readonly<Record<string, { exerciseId: string | null }>> | null): "missing" | "not_linked" {
  if (!library) return "not_linked";
  return moves.every((move) => hasOwn(library, move) && library[move].exerciseId === null) ? "missing" : "not_linked";
}

/** Planned rounds shown as "done / planned", "—" when a number is not showable. */
export function roundsParts(summary: HiitSummary): { done: string; planned: string } {
  const show = (value: number) => (usable(value) ? String(Math.floor(value)) : "—");
  return { done: show(summary.roundsCompleted), planned: show(summary.roundsPlanned) };
}
