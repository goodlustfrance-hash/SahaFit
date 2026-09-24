/**
 * Curated move catalog of the Cardio HIIT / Tabata module (pure data, no Prisma: tests, scripts and the browser import it).
 *
 * A move is picked by hand, never by the TYPE attribute of the library: that attribute tags every combat drill as CARDIO and
 * several obvious HIIT moves as STRENGTH. `ref` is either an id of the open dataset (data/free-exercise-db/exercises.json) or a
 * SahaFit drill slug ("sf-…", defined in scripts/technique-drills*.ts, trx-drills.ts or hiit-drills.ts); the database key is
 * `exerciseSlugEn(ref)`. Display names and coaching cues live in i18n (hiit.moves.<key>), not in the database.
 *
 * Content (moves, levels, impact, areas, MET values) is written by SahaFit's development team and is not yet validated by a coach.
 */
import { exerciseSlugEn } from "./exercise-slug";

import type { HiitEquipment, HiitLevel } from "./types";

/** Main body area worked: the generator alternates them so two neighbouring intervals do not load the same muscles. */
export type HiitMoveArea = "lower" | "upper" | "core" | "full";
/** Bodyweight moves are always available; the others need the matching equipment chip. */
export type HiitMoveEquipment = "bodyweight" | HiitEquipment;
/** "high" = the feet (or hands) leave the floor and land: excluded by the "low impact / no jumps" option. */
export type HiitImpact = "low" | "high";

/** A MET value with the Compendium code it comes from (traceability). */
export interface HiitMet {
  value: number;
  code: string;
}

export interface HiitMove {
  key: string;
  ref: string;
  equipment: HiitMoveEquipment;
  impact: HiitImpact;
  /** Levels the generator proposes the move to. */
  levels: readonly HiitLevel[];
  area: HiitMoveArea;
  /** MET of the work interval. */
  met: HiitMet;
  /** Low-impact bodyweight replacement (key), for every high-impact move. */
  lowImpactAlt?: string;
}

/**
 * MET values of the 2024 Adult Compendium of Physical Activities (Herrmann SD et al., J Sport Health Sci 2024;13(1):6-12),
 * checked on pacompendium.com on 2026-09-24: "Conditioning Exercise" (02xxx) and "Sports" (15xxx) pages. None of these codes is
 * marked as an estimated value there. They apply to the work intervals only; rest, warm-up and cool-down have their own MET in
 * calories.ts. The Compendium measures the activity, not one person: the result stays an estimate.
 */
const MET = {
  /** 02214: High intensity interval exercise, burpees, mountain climbers, squat jumps, Tabata, vigorous effort. */
  hiitVigorous: { value: 11.0, code: "02214" },
  /** 02210: High intensity interval exercise, moderate effort (low-impact cardio moves done in intervals). */
  hiitModerate: { value: 7.0, code: "02210" },
  /** 02020: Calisthenics (e.g., pushups, sit ups, pull-ups, jumping jacks, burpees, battling ropes), vigorous effort. */
  calisthenicsVigorous: { value: 7.5, code: "02020" },
  /** 02057: Body weight resistance exercises (e.g., squat, lunge, push-up, crunch), high intensity. */
  bodyweightHigh: { value: 6.5, code: "02057" },
  /** 02024: Calisthenics (e.g., curl ups, abdominal crunches, plank), light effort: a static hold stays light. */
  calisthenicsLight: { value: 2.8, code: "02024" },
  /** 02058: Kettlebell swings. */
  kettlebellSwings: { value: 9.8, code: "02058" },
  /** 02040: Circuit training, including kettlebells, some aerobic movement with minimal rest, general, vigorous intensity. */
  kettlebellCircuit: { value: 7.5, code: "02040" },
  /** 02068: Rope skipping exercise, general (the most conservative general rope line; 15551 moderate pace is 11.8). */
  ropeSkipping: { value: 11.0, code: "02068" },
  /** 15125: Boxing, simulated boxing round, exercise. */
  simulatedBoxing: { value: 9.3, code: "15125" },
} as const satisfies Record<string, HiitMet>;

const ALL: readonly HiitLevel[] = ["beginner", "intermediate", "advanced"];
const NOT_BEGINNER: readonly HiitLevel[] = ["intermediate", "advanced"];
const UP_TO_INTERMEDIATE: readonly HiitLevel[] = ["beginner", "intermediate"];
const ADVANCED: readonly HiitLevel[] = ["advanced"];

export const HIIT_MOVES: readonly HiitMove[] = [
  // ------------------------------------------------------------------ Lower body
  { key: "squat", ref: "Bodyweight_Squat", equipment: "bodyweight", impact: "low", levels: ALL, area: "lower", met: MET.bodyweightHigh },
  // Walking lunge of the dataset; the cue says it can be done in place, alternating legs
  {
    key: "lunge",
    ref: "Bodyweight_Walking_Lunge",
    equipment: "bodyweight",
    impact: "low",
    levels: ALL,
    area: "lower",
    met: MET.bodyweightHigh,
  },
  {
    key: "jump_squat",
    ref: "Freehand_Jump_Squat",
    equipment: "bodyweight",
    impact: "high",
    levels: NOT_BEGINNER,
    area: "lower",
    met: MET.hiitVigorous,
    lowImpactAlt: "squat",
  },
  // Split_Jump rather than Scissors_Jump: same movement in the dataset, and this one has a reviewed video
  {
    key: "split_jump",
    ref: "Split_Jump",
    equipment: "bodyweight",
    impact: "high",
    levels: NOT_BEGINNER,
    area: "lower",
    met: MET.hiitVigorous,
    lowImpactAlt: "lunge",
  },
  {
    key: "tuck_jump",
    ref: "Knee_Tuck_Jump",
    equipment: "bodyweight",
    impact: "high",
    levels: ADVANCED,
    area: "lower",
    met: MET.hiitVigorous,
    lowImpactAlt: "squat",
  },
  // A SahaFit drill: the dataset only has Lateral_Bound, a long plyometric bound, not the rhythmic skater hop
  {
    key: "skater",
    ref: "sf-skaters",
    equipment: "bodyweight",
    impact: "high",
    levels: NOT_BEGINNER,
    area: "lower",
    met: MET.hiitVigorous,
    lowImpactAlt: "lunge",
  },
  {
    key: "high_knees",
    ref: "sf-high-knees",
    equipment: "bodyweight",
    impact: "high",
    levels: ALL,
    area: "lower",
    met: MET.hiitVigorous,
    lowImpactAlt: "knee_drive",
  },
  // A SahaFit drill: Single_Leg_Butt_Kick of the dataset is a jump, not the jogging butt kicks
  {
    key: "butt_kicks",
    ref: "sf-butt-kicks",
    equipment: "bodyweight",
    impact: "high",
    levels: ALL,
    area: "lower",
    met: MET.hiitModerate,
    lowImpactAlt: "knee_drive",
  },

  // ------------------------------------------------------------------ Core
  {
    key: "knee_drive",
    ref: "sf-standing-knee-drive",
    equipment: "bodyweight",
    impact: "low",
    levels: ALL,
    area: "core",
    met: MET.hiitModerate,
  },
  // Plyometric in the dataset (category "plyometrics", "explosively reverse the positions of your legs"): the feet leave
  // the floor at every switch, so it is high impact and replaced by knee drives when the user asks for no jumps
  {
    key: "mountain_climber",
    ref: "Mountain_Climbers",
    equipment: "bodyweight",
    impact: "high",
    levels: ALL,
    area: "core",
    met: MET.hiitVigorous,
    lowImpactAlt: "knee_drive",
  },
  { key: "plank", ref: "Plank", equipment: "bodyweight", impact: "low", levels: ALL, area: "core", met: MET.calisthenicsLight },
  {
    key: "plank_jack",
    ref: "sf-plank-jacks",
    equipment: "bodyweight",
    impact: "high",
    levels: NOT_BEGINNER,
    area: "core",
    met: MET.calisthenicsVigorous,
    lowImpactAlt: "spider_crawl",
  },
  // Air_Bike of the dataset is the bicycle crunch
  { key: "bicycle_crunch", ref: "Air_Bike", equipment: "bodyweight", impact: "low", levels: ALL, area: "core", met: MET.bodyweightHigh },
  {
    key: "russian_twist",
    ref: "Russian_Twist",
    equipment: "bodyweight",
    impact: "low",
    levels: NOT_BEGINNER,
    area: "core",
    met: MET.bodyweightHigh,
  },
  {
    key: "spider_crawl",
    ref: "Spider_Crawl",
    equipment: "bodyweight",
    impact: "low",
    levels: NOT_BEGINNER,
    area: "core",
    met: MET.bodyweightHigh,
  },

  // ------------------------------------------------------------------ Upper body
  { key: "pushup", ref: "Pushups", equipment: "bodyweight", impact: "low", levels: NOT_BEGINNER, area: "upper", met: MET.bodyweightHigh },
  {
    key: "incline_pushup",
    ref: "Incline_Push-Up",
    equipment: "bodyweight",
    impact: "low",
    levels: UP_TO_INTERMEDIATE,
    area: "upper",
    met: MET.bodyweightHigh,
  },
  {
    key: "plyo_pushup",
    ref: "Plyo_Push-up",
    equipment: "bodyweight",
    impact: "high",
    levels: ADVANCED,
    area: "upper",
    met: MET.calisthenicsVigorous,
    lowImpactAlt: "pushup",
  },
  // Punches in the air without bouncing on the feet: low impact
  {
    key: "shadow_boxing",
    ref: "sf-shadow-boxing",
    equipment: "bodyweight",
    impact: "low",
    levels: ALL,
    area: "upper",
    met: MET.simulatedBoxing,
  },

  // ------------------------------------------------------------------ Full body
  {
    key: "jumping_jack",
    ref: "sf-jumping-jacks",
    equipment: "bodyweight",
    impact: "high",
    levels: ALL,
    area: "full",
    met: MET.calisthenicsVigorous,
    lowImpactAlt: "step_jack",
  },
  { key: "step_jack", ref: "sf-step-jacks", equipment: "bodyweight", impact: "low", levels: ALL, area: "full", met: MET.hiitModerate },
  // Star_Jump of the dataset is a squat jump that opens into a star, not a jumping jack
  {
    key: "star_jump",
    ref: "Star_Jump",
    equipment: "bodyweight",
    impact: "high",
    levels: NOT_BEGINNER,
    area: "full",
    met: MET.hiitVigorous,
    lowImpactAlt: "step_jack",
  },
  {
    key: "burpee",
    ref: "sf-burpee",
    equipment: "bodyweight",
    impact: "high",
    levels: NOT_BEGINNER,
    area: "full",
    met: MET.hiitVigorous,
    lowImpactAlt: "step_back_burpee",
  },
  // The beginner burpee: no push-up and no jump at the top, only the feet jump back
  {
    key: "squat_thrust",
    ref: "sf-squat-thrust",
    equipment: "bodyweight",
    impact: "high",
    levels: UP_TO_INTERMEDIATE,
    area: "full",
    met: MET.hiitVigorous,
    lowImpactAlt: "step_back_burpee",
  },
  {
    key: "step_back_burpee",
    ref: "sf-step-back-burpee",
    equipment: "bodyweight",
    impact: "low",
    levels: ALL,
    area: "full",
    met: MET.hiitModerate,
  },
  {
    key: "sprawl",
    ref: "sf-sprawl",
    equipment: "bodyweight",
    impact: "high",
    levels: NOT_BEGINNER,
    area: "full",
    met: MET.hiitVigorous,
    lowImpactAlt: "step_back_burpee",
  },

  // ------------------------------------------------------------------ Jump rope ("rope" chip = a skipping rope, not battling ropes)
  {
    key: "jump_rope",
    ref: "Rope_Jumping",
    equipment: "rope",
    impact: "high",
    levels: ALL,
    area: "full",
    met: MET.ropeSkipping,
    lowImpactAlt: "step_jack",
  },

  // ------------------------------------------------------------------ Kettlebell
  // A SahaFit drill: the dataset only has the one-arm swing, and the two-hand swing is the one taught first
  {
    key: "kb_swing",
    ref: "sf-kettlebell-swing",
    equipment: "kettlebell",
    impact: "low",
    levels: ALL,
    area: "lower",
    met: MET.kettlebellSwings,
  },
  {
    key: "kb_one_arm_swing",
    ref: "One-Arm_Kettlebell_Swings",
    equipment: "kettlebell",
    impact: "low",
    levels: NOT_BEGINNER,
    area: "lower",
    met: MET.kettlebellSwings,
  },
  {
    key: "goblet_squat",
    ref: "Goblet_Squat",
    equipment: "kettlebell",
    impact: "low",
    levels: ALL,
    area: "lower",
    met: MET.kettlebellCircuit,
  },
  {
    key: "kb_thruster",
    ref: "Kettlebell_Thruster",
    equipment: "kettlebell",
    impact: "low",
    levels: NOT_BEGINNER,
    area: "full",
    met: MET.kettlebellCircuit,
  },
  {
    key: "kb_high_pull",
    ref: "Kettlebell_Sumo_High_Pull",
    equipment: "kettlebell",
    impact: "low",
    levels: NOT_BEGINNER,
    area: "upper",
    met: MET.kettlebellCircuit,
  },
];

const BY_KEY = new Map(HIIT_MOVES.map((move) => [move.key, move]));

export const HIIT_MOVE_KEYS: readonly string[] = HIIT_MOVES.map((move) => move.key);

export const isHiitMoveKey = (key: unknown): key is string => typeof key === "string" && BY_KEY.has(key);

export const getHiitMove = (key: string): HiitMove | undefined => BY_KEY.get(key);

/** Work MET per move key, the shape calories.ts expects. */
export const HIIT_MET_BY_MOVE: Readonly<Record<string, number>> = Object.fromEntries(HIIT_MOVES.map((move) => [move.key, move.met.value]));

/** Every exercise reference of the catalog, without duplicates (server resolution, video search, tests). */
export const allHiitRefs = (): string[] => [...new Set(HIIT_MOVES.map((move) => move.ref))];

/** Database key (Exercise.slugEn) of a move, null for an unknown key. */
export const hiitMoveSlugEn = (key: string): string | null => {
  const move = BY_KEY.get(key);
  return move ? exerciseSlugEn(move.ref) : null;
};
