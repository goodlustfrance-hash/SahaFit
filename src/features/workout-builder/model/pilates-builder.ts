import { ExerciseAttributeValueEnum as V } from "@prisma/client";

import type { PilatesLevel } from "@/features/pilates/model/pilates-moves";

import { paths } from "@/shared/constants/paths";
import { PILATES_LEVELS, PILATES_MOVES, isPilatesMoveSlug } from "@/features/pilates/model/pilates-moves";


/**
 * The Pilates mode of the custom workout builder (/seance): instead of equipment then the body map, the member picks
 * Pilates and a level, then the zones to work, and gets SahaFit's mat moves only (`sf-pilates-*`). Pure data, shared by
 * the builder's screens and its server actions.
 */

export const BUILDER_DISCIPLINES = ["pilates"] as const;

/** The builder opened on Pilates (Pilates page, home challenge, AI coach), without the locale */
export const PILATES_WORKOUT_HREF = `${paths.workout}?discipline=pilates`;
/** null: the usual builder (equipment, body map) */
export type BuilderDiscipline = (typeof BUILDER_DISCIPLINES)[number] | null;

/** The zones offered in Pilates mode: each one is worked by several mat moves from the beginner level up (checked by a test) */
export const PILATES_ZONES = [V.ABDOMINALS, V.OBLIQUES, V.BACK, V.GLUTES, V.HAMSTRINGS, V.HIP_FLEXOR] as const;
export type PilatesZone = (typeof PILATES_ZONES)[number];

/** The picture of each zone: a move that works it (SahaFit's drawings of the moves) */
export const PILATES_ZONE_PICTURES: Record<PilatesZone, string> = {
  [V.ABDOMINALS]: "/images/pilates/moves/sf-pilates-hundred.webp",
  [V.OBLIQUES]: "/images/pilates/moves/sf-pilates-spine-twist.webp",
  [V.BACK]: "/images/pilates/moves/sf-pilates-swan.webp",
  [V.GLUTES]: "/images/pilates/moves/sf-pilates-shoulder-bridge.webp",
  [V.HAMSTRINGS]: "/images/pilates/moves/sf-pilates-single-leg-kick.webp",
  [V.HIP_FLEXOR]: "/images/pilates/moves/sf-pilates-leg-circles.webp",
};

/** The muscles of the body map of the usual builder (ui/muscle-selection.tsx): what stays chosen when Pilates is left */
export const BODY_MAP_MUSCLES: readonly V[] = [
  V.ABDOMINALS,
  V.BACK,
  V.BICEPS,
  V.CALVES,
  V.CHEST,
  V.FOREARMS,
  V.GLUTES,
  V.HAMSTRINGS,
  V.OBLIQUES,
  V.QUADRICEPS,
  V.SHOULDERS,
  V.TRAPS,
  V.TRICEPS,
];

export const DEFAULT_PILATES_LEVEL: PilatesLevel = "beginner";

export const isPilatesZone = (muscle: V): muscle is PilatesZone => (PILATES_ZONES as readonly V[]).includes(muscle);

/** The moves a member of this level is given: the moves of the level and of the levels below it, in teaching order */
export function pilatesSlugsUpTo(level: PilatesLevel): string[] {
  const max = PILATES_LEVELS.indexOf(level);
  return PILATES_MOVES.filter((move) => PILATES_LEVELS.indexOf(move.level) <= max).map((move) => move.slug);
}

/** Position of a move in the teaching order (a class starts with the basics); other exercises go last */
export function pilatesTeachingRank(slug: string | null | undefined): number {
  const index = PILATES_MOVES.findIndex((move) => move.slug === slug);
  return index === -1 ? PILATES_MOVES.length : index;
}

/** The exercises in the order of a Pilates class (stable for the exercises that are not Pilates moves) */
export function inTeachingOrder<T extends { slugEn?: string | null }>(exercises: readonly T[]): T[] {
  return [...exercises].sort((a, b) => pilatesTeachingRank(a.slugEn) - pilatesTeachingRank(b.slugEn));
}

/** A finished workout made of Pilates moves only: repeating it goes back to the Pilates mode */
export function isPilatesWorkout(exercises: ReadonlyArray<{ slugEn?: string | null }>): boolean {
  return exercises.length > 0 && exercises.every((exercise) => Boolean(exercise.slugEn) && isPilatesMoveSlug(exercise.slugEn as string));
}

/** The level a set of moves needs: the highest one among them (the beginner level for none) */
export function pilatesLevelOf(slugs: ReadonlyArray<string | null | undefined>): PilatesLevel {
  const ranks = slugs
    .map((slug) => PILATES_MOVES.find((move) => move.slug === slug))
    .map((move) => (move ? PILATES_LEVELS.indexOf(move.level) : 0));
  return PILATES_LEVELS[Math.max(0, ...ranks)];
}

/** The muscles that stay chosen when the member switches between Pilates and the usual builder */
export function musclesKeptFor(discipline: BuilderDiscipline, muscles: readonly V[]): V[] {
  return muscles.filter((muscle) => (discipline === "pilates" ? isPilatesZone(muscle) : BODY_MAP_MUSCLES.includes(muscle)));
}
