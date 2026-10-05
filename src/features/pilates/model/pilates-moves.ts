/**
 * The Pilates mat moves of SahaFit (`sf-pilates-*` drills, texts in scripts/pilates-drills.ts), with the level each one
 * is taught at. Pure data: the /pilates page groups the moves by level with it, and the program generator only gives a
 * move to the members who have its level (the `minLevel` of its options in generator-templates.ts, checked by a test).
 */

export const PILATES_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type PilatesLevel = (typeof PILATES_LEVELS)[number];

/** What a move mainly works, shown as a tag next to it */
export const PILATES_FOCUSES = ["breathing", "core", "back", "hips", "mobility", "strength"] as const;
export type PilatesFocus = (typeof PILATES_FOCUSES)[number];

export interface PilatesMove {
  slug: `sf-pilates-${string}`;
  level: PilatesLevel;
  focus: PilatesFocus;
}

/** In teaching order inside each level: the basics first, the classical mat order after them */
export const PILATES_MOVES: readonly PilatesMove[] = [
  // Beginner: the foundations and the classical moves every class starts with
  { slug: "sf-pilates-breathing", level: "beginner", focus: "breathing" },
  { slug: "sf-pilates-pelvic-curl", level: "beginner", focus: "hips" },
  { slug: "sf-pilates-chest-lift", level: "beginner", focus: "core" },
  { slug: "sf-pilates-toe-taps", level: "beginner", focus: "core" },
  { slug: "sf-pilates-hundred", level: "beginner", focus: "core" },
  { slug: "sf-pilates-half-roll-back", level: "beginner", focus: "core" },
  { slug: "sf-pilates-leg-circles", level: "beginner", focus: "hips" },
  { slug: "sf-pilates-rolling-like-a-ball", level: "beginner", focus: "core" },
  { slug: "sf-pilates-single-leg-stretch", level: "beginner", focus: "core" },
  { slug: "sf-pilates-spine-stretch-forward", level: "beginner", focus: "mobility" },
  { slug: "sf-pilates-saw", level: "beginner", focus: "mobility" },
  { slug: "sf-pilates-spine-twist", level: "beginner", focus: "mobility" },
  { slug: "sf-pilates-swan", level: "beginner", focus: "back" },
  { slug: "sf-pilates-swimming", level: "beginner", focus: "back" },
  { slug: "sf-pilates-single-leg-kick", level: "beginner", focus: "back" },
  { slug: "sf-pilates-quadruped-reach", level: "beginner", focus: "back" },
  { slug: "sf-pilates-side-kick", level: "beginner", focus: "hips" },
  { slug: "sf-pilates-clam", level: "beginner", focus: "hips" },
  { slug: "sf-pilates-mermaid", level: "beginner", focus: "mobility" },

  // Intermediate: longer levers, more balance and coordination
  { slug: "sf-pilates-roll-up", level: "intermediate", focus: "core" },
  { slug: "sf-pilates-double-leg-stretch", level: "intermediate", focus: "core" },
  { slug: "sf-pilates-scissors", level: "intermediate", focus: "core" },
  { slug: "sf-pilates-criss-cross", level: "intermediate", focus: "core" },
  { slug: "sf-pilates-single-leg-teaser", level: "intermediate", focus: "core" },
  { slug: "sf-pilates-open-leg-rocker", level: "intermediate", focus: "core" },
  { slug: "sf-pilates-corkscrew", level: "intermediate", focus: "core" },
  { slug: "sf-pilates-double-leg-kick", level: "intermediate", focus: "back" },
  { slug: "sf-pilates-shoulder-bridge", level: "intermediate", focus: "hips" },
  { slug: "sf-pilates-leg-pull-front", level: "intermediate", focus: "strength" },
  { slug: "sf-pilates-side-bend", level: "intermediate", focus: "strength" },
  { slug: "sf-pilates-push-up", level: "intermediate", focus: "strength" },

  // Advanced: the classical moves that need control of the whole spine
  { slug: "sf-pilates-teaser", level: "advanced", focus: "core" },
  { slug: "sf-pilates-neck-pull", level: "advanced", focus: "core" },
  { slug: "sf-pilates-roll-over", level: "advanced", focus: "mobility" },
  { slug: "sf-pilates-seal", level: "advanced", focus: "core" },
  { slug: "sf-pilates-leg-pull-back", level: "advanced", focus: "strength" },
];

/** The moves of each level, in teaching order */
export function pilatesMovesByLevel(moves: readonly PilatesMove[] = PILATES_MOVES): Array<[PilatesLevel, PilatesMove[]]> {
  return PILATES_LEVELS.map((level): [PilatesLevel, PilatesMove[]] => [level, moves.filter((move) => move.level === level)]);
}

export const isPilatesMoveSlug = (slug: string): boolean => PILATES_MOVES.some((move) => move.slug === slug);
