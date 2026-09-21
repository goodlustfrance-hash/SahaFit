/**
 * Content of the program generator: movement patterns, session templates and one weekly plan per discipline.
 *
 * Exercises are referenced by their id in the open free-exercise-db dataset (imported with `pnpm run import:exercise-db`)
 * or by the slug of a SahaFit combat drill (`sf-...`, created with `pnpm run seed:programs`).
 * This file has no dependency on the database, so that it can be tested and reused by scripts.
 */

/** bodyweight = no equipment, home = dumbbells / kettlebell / pull-up bar / rope / heavy bag, gym = full gym */
export const EQUIPMENT_TIERS = ["bodyweight", "home", "gym"] as const;
export type EquipmentTier = (typeof EQUIPMENT_TIERS)[number];

/**
 * main: heavy compound lift - accessory: lighter strength work - power: explosive, low reps
 * core: abdominal reps - hold: static hold in seconds - interval: short timed effort - round: combat round in minutes
 */
export type Scheme = "main" | "accessory" | "power" | "core" | "hold" | "interval" | "round";

export interface ExerciseOption {
  /** free-exercise-db id, or `sf-...` slug of a SahaFit combat drill */
  ref: string;
  tier: EquipmentTier;
  /** true when the set is done with an external load (the user logs a weight) */
  loaded?: boolean;
}

export interface Pattern {
  scheme: Scheme;
  /** Ordered from the best equipped option to the bodyweight fallback */
  options: ExerciseOption[];
}

const gym = (ref: string): ExerciseOption => ({ ref, tier: "gym", loaded: true });
const home = (ref: string, loaded = true): ExerciseOption => ({ ref, tier: "home", loaded });
const body = (ref: string): ExerciseOption => ({ ref, tier: "bodyweight" });

export const PATTERNS = {
  // Lower body
  squat: { scheme: "main", options: [gym("Barbell_Squat"), home("Goblet_Squat"), body("Bodyweight_Squat")] },
  hinge: { scheme: "main", options: [gym("Romanian_Deadlift"), home("One-Arm_Kettlebell_Swings"), body("Butt_Lift_Bridge")] },
  deadlift: { scheme: "main", options: [gym("Barbell_Deadlift"), home("One-Arm_Kettlebell_Swings"), body("Superman")] },
  lunge: { scheme: "accessory", options: [home("Dumbbell_Lunges"), body("Bodyweight_Walking_Lunge")] },
  splitSquat: { scheme: "accessory", options: [home("Split_Squat_with_Dumbbells"), body("Step-up_with_Knee_Raise")] },
  hipThrust: { scheme: "accessory", options: [gym("Barbell_Hip_Thrust"), body("Butt_Lift_Bridge")] },
  legCurl: { scheme: "accessory", options: [gym("Lying_Leg_Curls"), body("Flutter_Kicks")] },
  calves: { scheme: "accessory", options: [gym("Standing_Calf_Raises"), home("Rope_Jumping", false)] },

  // Upper body
  pushHorizontal: { scheme: "main", options: [gym("Barbell_Bench_Press_-_Medium_Grip"), home("Dumbbell_Bench_Press"), body("Pushups")] },
  pushIncline: { scheme: "accessory", options: [home("Incline_Dumbbell_Press"), body("Push-Ups_With_Feet_Elevated")] },
  pushVertical: {
    scheme: "main",
    options: [gym("Standing_Military_Press"), home("Dumbbell_Shoulder_Press"), body("Push-Ups_With_Feet_Elevated")],
  },
  pullVertical: { scheme: "main", options: [gym("Wide-Grip_Lat_Pulldown"), home("Pullups", false), body("Superman")] },
  pullHorizontal: {
    scheme: "main",
    options: [gym("Bent_Over_Barbell_Row"), home("One-Arm_Dumbbell_Row"), body("Hyperextensions_With_No_Hyperextension_Bench")],
  },
  pullCable: { scheme: "accessory", options: [gym("Seated_Cable_Rows"), home("Bent_Over_Two-Dumbbell_Row"), body("Superman")] },
  chinUp: { scheme: "main", options: [home("Chin-Up", false)] },
  triceps: { scheme: "accessory", options: [gym("Triceps_Pushdown"), body("Push-Ups_-_Close_Triceps_Position")] },
  dips: { scheme: "accessory", options: [gym("Dips_-_Triceps_Version"), body("Bench_Dips")] },
  biceps: { scheme: "accessory", options: [home("Dumbbell_Bicep_Curl")] },
  lateralRaise: { scheme: "accessory", options: [home("Side_Lateral_Raise")] },
  rearDelts: { scheme: "accessory", options: [gym("Face_Pull")] },
  carry: { scheme: "interval", options: [home("Farmers_Walk")] },
  ropeClimb: { scheme: "power", options: [gym("Rope_Climb")] },
  neckFrontBack: { scheme: "hold", options: [body("Isometric_Neck_Exercise_-_Front_And_Back")] },
  neckSides: { scheme: "hold", options: [body("Isometric_Neck_Exercise_-_Sides")] },

  // Power
  clean: { scheme: "power", options: [gym("Power_Clean"), home("Kettlebell_Sumo_High_Pull"), body("Freehand_Jump_Squat")] },
  pushPress: { scheme: "power", options: [gym("Push_Press"), home("Kettlebell_Thruster"), body("Plyo_Push-up")] },
  jumpSquat: { scheme: "power", options: [body("Freehand_Jump_Squat")] },
  tuckJump: { scheme: "power", options: [body("Knee_Tuck_Jump")] },
  splitJump: { scheme: "power", options: [body("Split_Jump")] },
  lateralBound: { scheme: "power", options: [body("Lateral_Bound")] },
  plyoPushUp: { scheme: "power", options: [body("Plyo_Push-up")] },
  chestPass: { scheme: "power", options: [home("Medicine_Ball_Chest_Pass"), body("Plyo_Push-up")] },
  scoopThrow: { scheme: "power", options: [home("Medicine_Ball_Scoop_Throw"), body("Star_Jump")] },
  getUp: { scheme: "power", options: [home("Kettlebell_Turkish_Get-Up_Squat_style"), body("Inchworm")] },

  // Core
  plank: { scheme: "hold", options: [body("Plank")] },
  sidePlank: { scheme: "hold", options: [body("Side_Bridge")] },
  rotation: { scheme: "core", options: [gym("Standing_Cable_Wood_Chop"), home("Medicine_Ball_Full_Twist"), body("Russian_Twist")] },
  russianTwist: { scheme: "core", options: [body("Russian_Twist")] },
  legRaise: { scheme: "core", options: [home("Hanging_Leg_Raise", false), body("Reverse_Crunch")] },
  crunch: { scheme: "core", options: [body("Crunches")] },
  airBike: { scheme: "core", options: [body("Air_Bike")] },
  deadBug: { scheme: "core", options: [body("Dead_Bug")] },
  jackknife: { scheme: "core", options: [body("Jackknife_Sit-Up")] },
  antiRotation: { scheme: "core", options: [gym("Pallof_Press"), body("Dead_Bug")] },
  backExtension: { scheme: "core", options: [body("Superman")] },

  // Conditioning
  mountainClimbers: { scheme: "interval", options: [body("Mountain_Climbers")] },
  burpees: { scheme: "interval", options: [body("sf-burpee")] },
  highKnees: { scheme: "interval", options: [body("sf-high-knees")] },
  starJumps: { scheme: "interval", options: [body("Star_Jump")] },
  crawl: { scheme: "interval", options: [body("Spider_Crawl")] },
  battleRopes: { scheme: "interval", options: [gym("Battling_Ropes"), body("Mountain_Climbers")] },
  jumpRope: { scheme: "round", options: [home("Rope_Jumping", false), body("sf-high-knees")] },

  // Combat drills
  shadowBoxing: { scheme: "round", options: [body("sf-shadow-boxing")] },
  shadowKickboxing: { scheme: "round", options: [body("sf-shadow-kickboxing")] },
  shadowMma: { scheme: "round", options: [body("sf-shadow-mma")] },
  bagPunches: { scheme: "round", options: [home("sf-heavy-bag-punches", false), body("sf-shadow-boxing")] },
  bagKicks: { scheme: "round", options: [home("sf-heavy-bag-kicks", false), body("sf-shadow-kickboxing")] },
  bagKnees: { scheme: "round", options: [home("sf-heavy-bag-knees", false), body("sf-high-knees")] },
  bagPower: { scheme: "interval", options: [home("sf-heavy-bag-power-shots", false), body("sf-burpee")] },
  groundAndPound: { scheme: "round", options: [home("sf-ground-and-pound", false), body("sf-shadow-mma")] },
  sprawl: { scheme: "interval", options: [body("sf-sprawl")] },
  penetrationStep: { scheme: "interval", options: [body("sf-penetration-step")] },
  hipEscape: { scheme: "interval", options: [body("sf-hip-escape")] },
  technicalStandUp: { scheme: "interval", options: [body("sf-technical-stand-up")] },
  bridge: { scheme: "interval", options: [body("sf-bridge-upa")] },
  deadHang: { scheme: "hold", options: [home("sf-dead-hang", false)] },
} satisfies Record<string, Pattern>;

export type PatternKey = keyof typeof PATTERNS;

export const SESSION_KINDS = [
  "full_body_a",
  "full_body_b",
  "full_body_c",
  "upper",
  "lower",
  "conditioning",
  "core",
  "boxing_rounds",
  "boxing_power",
  "boxing_legs",
  "boxing_cardio",
  "thai_rounds",
  "thai_legs",
  "thai_clinch",
  "thai_cardio",
  "mma_strength",
  "mma_conditioning",
  "mma_pull_grip",
  "mma_power",
  "ground_movement",
  "grappling_pull_grip",
  "grappling_hips",
  "grappling_push_neck",
  "grappling_conditioning",
] as const;
export type SessionKind = (typeof SESSION_KINDS)[number];

/**
 * A slot is a pattern plus a priority: when the session is short, only the slots with the lowest priority
 * numbers are kept, in their original order.
 */
export type Slot = [pattern: PatternKey, priority: number];

export const SESSION_TEMPLATES: Record<SessionKind, Slot[]> = {
  // General fitness
  full_body_a: [
    ["squat", 1],
    ["pushHorizontal", 2],
    ["pullHorizontal", 3],
    ["hinge", 5],
    ["pushVertical", 6],
    ["lunge", 7],
    ["biceps", 9],
    ["plank", 4],
    ["airBike", 8],
  ],
  full_body_b: [
    ["deadlift", 1],
    ["pushVertical", 2],
    ["pullVertical", 3],
    ["splitSquat", 5],
    ["pushIncline", 6],
    ["pullCable", 7],
    ["triceps", 9],
    ["legRaise", 4],
    ["sidePlank", 8],
  ],
  full_body_c: [
    ["clean", 5],
    ["squat", 1],
    ["dips", 2],
    ["chinUp", 3],
    ["hipThrust", 6],
    ["lateralRaise", 8],
    ["rearDelts", 9],
    ["rotation", 4],
    ["deadBug", 7],
  ],
  upper: [
    ["pushHorizontal", 1],
    ["pullVertical", 2],
    ["pushVertical", 3],
    ["pullHorizontal", 4],
    ["pushIncline", 7],
    ["lateralRaise", 8],
    ["biceps", 6],
    ["triceps", 5],
    ["plank", 9],
  ],
  lower: [
    ["squat", 1],
    ["hinge", 2],
    ["lunge", 3],
    ["hipThrust", 5],
    ["legCurl", 7],
    ["calves", 6],
    ["jumpSquat", 8],
    ["legRaise", 4],
    ["backExtension", 9],
  ],
  conditioning: [
    ["jumpRope", 1],
    ["burpees", 2],
    ["mountainClimbers", 3],
    ["jumpSquat", 5],
    ["battleRopes", 7],
    ["starJumps", 6],
    ["crawl", 8],
    ["plank", 4],
    ["airBike", 9],
  ],
  core: [
    ["plank", 1],
    ["legRaise", 2],
    ["rotation", 3],
    ["sidePlank", 4],
    ["deadBug", 5],
    ["jackknife", 7],
    ["backExtension", 6],
    ["crunch", 8],
    ["mountainClimbers", 9],
  ],

  // Boxing
  boxing_rounds: [
    ["jumpRope", 1],
    ["shadowBoxing", 2],
    ["bagPunches", 3],
    ["bagPower", 5],
    ["burpees", 7],
    ["russianTwist", 4],
    ["plank", 6],
    ["neckFrontBack", 8],
    ["legRaise", 9],
  ],
  boxing_power: [
    ["chestPass", 1],
    ["pushHorizontal", 2],
    ["pullHorizontal", 3],
    ["pushPress", 4],
    ["pullVertical", 6],
    ["rotation", 5],
    ["lateralRaise", 8],
    ["triceps", 9],
    ["plank", 7],
  ],
  boxing_legs: [
    ["jumpSquat", 3],
    ["squat", 1],
    ["lunge", 2],
    ["hinge", 5],
    ["lateralBound", 6],
    ["calves", 4],
    ["splitJump", 8],
    ["legRaise", 7],
    ["sidePlank", 9],
  ],
  boxing_cardio: [
    ["jumpRope", 1],
    ["shadowBoxing", 2],
    ["highKnees", 4],
    ["bagPower", 3],
    ["mountainClimbers", 5],
    ["burpees", 6],
    ["starJumps", 8],
    ["airBike", 7],
    ["neckSides", 9],
  ],

  // Muay Thai
  thai_rounds: [
    ["jumpRope", 1],
    ["shadowKickboxing", 2],
    ["bagKicks", 3],
    ["bagKnees", 4],
    ["bagPunches", 6],
    ["burpees", 8],
    ["rotation", 5],
    ["plank", 7],
    ["neckFrontBack", 9],
  ],
  thai_legs: [
    ["squat", 1],
    ["splitSquat", 2],
    ["hinge", 3],
    ["hipThrust", 5],
    ["tuckJump", 6],
    ["calves", 4],
    ["lateralBound", 8],
    ["legRaise", 7],
    ["sidePlank", 9],
  ],
  thai_clinch: [
    ["pullVertical", 1],
    ["pullHorizontal", 2],
    ["pushPress", 3],
    ["pushHorizontal", 5],
    ["neckFrontBack", 4],
    ["neckSides", 7],
    ["biceps", 8],
    ["carry", 9],
    ["rotation", 6],
  ],
  thai_cardio: [
    ["jumpRope", 1],
    ["shadowKickboxing", 2],
    ["bagKnees", 3],
    ["highKnees", 5],
    ["burpees", 4],
    ["mountainClimbers", 6],
    ["splitJump", 8],
    ["russianTwist", 7],
    ["plank", 9],
  ],

  // MMA
  mma_strength: [
    ["squat", 1],
    ["pushHorizontal", 2],
    ["pullVertical", 3],
    ["deadlift", 4],
    ["pushVertical", 6],
    ["pullHorizontal", 7],
    ["lunge", 8],
    ["plank", 5],
    ["neckFrontBack", 9],
  ],
  mma_conditioning: [
    ["jumpRope", 5],
    ["shadowMma", 1],
    ["sprawl", 2],
    ["bagPunches", 3],
    ["groundAndPound", 4],
    ["burpees", 6],
    ["mountainClimbers", 7],
    ["crawl", 9],
    ["russianTwist", 8],
  ],
  mma_pull_grip: [
    ["chinUp", 1],
    ["pullHorizontal", 2],
    ["carry", 3],
    ["pullCable", 5],
    ["deadHang", 6],
    ["biceps", 7],
    ["neckFrontBack", 4],
    ["neckSides", 8],
    ["backExtension", 9],
  ],
  mma_power: [
    ["clean", 1],
    ["jumpSquat", 2],
    ["chestPass", 3],
    ["pushPress", 4],
    ["scoopThrow", 6],
    ["plyoPushUp", 7],
    ["lateralBound", 8],
    ["rotation", 5],
    ["legRaise", 9],
  ],
  ground_movement: [
    ["hipEscape", 1],
    ["bridge", 2],
    ["technicalStandUp", 3],
    ["sprawl", 4],
    ["getUp", 5],
    ["crawl", 7],
    ["plank", 6],
    ["legRaise", 8],
    ["sidePlank", 9],
  ],

  // Grappling
  grappling_pull_grip: [
    ["pullVertical", 1],
    ["pullHorizontal", 2],
    ["carry", 3],
    ["chinUp", 5],
    ["deadHang", 4],
    ["ropeClimb", 8],
    ["biceps", 6],
    ["rearDelts", 9],
    ["backExtension", 7],
  ],
  grappling_hips: [
    ["deadlift", 1],
    ["hipThrust", 2],
    ["squat", 3],
    ["hinge", 5],
    ["splitSquat", 6],
    ["bridge", 4],
    ["legCurl", 8],
    ["rotation", 7],
    ["sidePlank", 9],
  ],
  grappling_push_neck: [
    ["pushHorizontal", 1],
    ["pushVertical", 2],
    ["dips", 3],
    ["neckFrontBack", 4],
    ["neckSides", 5],
    ["pushIncline", 7],
    ["triceps", 8],
    ["plank", 6],
    ["antiRotation", 9],
  ],
  grappling_conditioning: [
    ["jumpRope", 5],
    ["sprawl", 1],
    ["penetrationStep", 2],
    ["technicalStandUp", 3],
    ["hipEscape", 4],
    ["burpees", 6],
    ["crawl", 7],
    ["mountainClimbers", 8],
    ["plank", 9],
  ],
};

/** Sessions of a training week, by priority: a plan with N sessions per week uses the first N entries. */
export const WEEKLY_PLANS = {
  fitness: ["full_body_a", "full_body_b", "conditioning", "upper", "lower", "full_body_c"],
  boxing: ["boxing_rounds", "boxing_power", "boxing_legs", "boxing_cardio", "full_body_a", "core"],
  muay_thai: ["thai_rounds", "thai_legs", "thai_clinch", "thai_cardio", "full_body_b", "core"],
  mma: ["mma_strength", "mma_conditioning", "mma_pull_grip", "mma_power", "ground_movement", "core"],
  grappling: ["grappling_pull_grip", "grappling_hips", "ground_movement", "grappling_push_neck", "grappling_conditioning", "core"],
} satisfies Record<string, SessionKind[]>;

/** Every exercise reference used by the generator */
export function allExerciseRefs(): string[] {
  const refs = new Set<string>();
  for (const pattern of Object.values(PATTERNS) as Pattern[]) {
    for (const option of pattern.options) refs.add(option.ref);
  }
  return [...refs];
}
