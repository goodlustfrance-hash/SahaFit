/**
 * Content of the program generator: movement patterns, session templates and one weekly plan per discipline.
 *
 * Exercises are referenced by their id in the open free-exercise-db dataset (imported with `pnpm run import:exercise-db`)
 * or by the slug of a SahaFit combat drill (`sf-...`, created with `pnpm run seed:programs`).
 * This file has no dependency on the database, so that it can be tested and reused by scripts.
 */

/** bodyweight = no equipment, home = dumbbells / kettlebell / pull-up bar / rope / heavy bag, gym = full gym */
/** trx = suspension straps + bodyweight only */
export const EQUIPMENT_TIERS = ["bodyweight", "home", "gym", "trx"] as const;
export type EquipmentTier = (typeof EQUIPMENT_TIERS)[number];

/**
 * main: heavy compound lift - accessory: lighter strength work - power: explosive, low reps
 * core: abdominal reps - hold: static hold in seconds - interval: short timed effort - round: combat round in minutes
 */
/** technique: repetitions of a movement, both sides, quality before speed */
export type Scheme = "main" | "accessory" | "power" | "core" | "hold" | "interval" | "round" | "technique";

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
const trx = (ref: string): ExerciseOption => ({ ref, tier: "trx" });

export const PATTERNS = {
  // Lower body
  squat: { scheme: "main", options: [trx("sf-trx-pistol-squat"), gym("Barbell_Squat"), home("Goblet_Squat"), body("Bodyweight_Squat")] },
  hinge: { scheme: "main", options: [gym("Romanian_Deadlift"), home("One-Arm_Kettlebell_Swings"), body("Butt_Lift_Bridge")] },
  deadlift: { scheme: "main", options: [gym("Barbell_Deadlift"), home("One-Arm_Kettlebell_Swings"), body("Superman")] },
  lunge: { scheme: "accessory", options: [trx("sf-trx-lunge"), home("Dumbbell_Lunges"), body("Bodyweight_Walking_Lunge")] },
  splitSquat: { scheme: "accessory", options: [trx("sf-trx-squat"), home("Split_Squat_with_Dumbbells"), body("Step-up_with_Knee_Raise")] },
  hipThrust: { scheme: "accessory", options: [gym("Barbell_Hip_Thrust"), body("Butt_Lift_Bridge")] },
  legCurl: { scheme: "accessory", options: [trx("sf-trx-hamstring-curl"), gym("Lying_Leg_Curls"), body("Flutter_Kicks")] },
  calves: { scheme: "accessory", options: [gym("Standing_Calf_Raises"), home("Rope_Jumping", false)] },

  // Upper body
  pushHorizontal: {
    scheme: "main",
    options: [trx("sf-trx-chest-press"), gym("Barbell_Bench_Press_-_Medium_Grip"), home("Dumbbell_Bench_Press"), body("Pushups")],
  },
  pushIncline: { scheme: "accessory", options: [home("Incline_Dumbbell_Press"), body("Push-Ups_With_Feet_Elevated")] },
  pushVertical: {
    scheme: "main",
    options: [gym("Standing_Military_Press"), home("Dumbbell_Shoulder_Press"), body("Push-Ups_With_Feet_Elevated")],
  },
  pullVertical: { scheme: "main", options: [gym("Wide-Grip_Lat_Pulldown"), home("Pullups", false), body("Superman")] },
  pullHorizontal: {
    scheme: "main",
    options: [
      trx("sf-trx-row"),
      gym("Bent_Over_Barbell_Row"),
      home("One-Arm_Dumbbell_Row"),
      body("Hyperextensions_With_No_Hyperextension_Bench"),
    ],
  },
  pullCable: {
    scheme: "accessory",
    options: [trx("sf-trx-y-fly"), gym("Seated_Cable_Rows"), home("Bent_Over_Two-Dumbbell_Row"), body("Superman")],
  },
  chinUp: { scheme: "main", options: [home("Chin-Up", false)] },
  triceps: {
    scheme: "accessory",
    options: [trx("sf-trx-triceps-extension"), gym("Triceps_Pushdown"), body("Push-Ups_-_Close_Triceps_Position")],
  },
  dips: { scheme: "accessory", options: [gym("Dips_-_Triceps_Version"), body("Bench_Dips")] },
  biceps: { scheme: "accessory", options: [trx("sf-trx-biceps-curl"), home("Dumbbell_Bicep_Curl")] },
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
  legRaise: { scheme: "core", options: [trx("sf-trx-pike"), home("Hanging_Leg_Raise", false), body("Reverse_Crunch")] },
  crunch: { scheme: "core", options: [body("Crunches")] },
  airBike: { scheme: "core", options: [body("Air_Bike")] },
  deadBug: { scheme: "core", options: [body("Dead_Bug")] },
  jackknife: { scheme: "core", options: [body("Jackknife_Sit-Up")] },
  antiRotation: { scheme: "core", options: [trx("sf-trx-fallout"), gym("Pallof_Press"), body("Dead_Bug")] },
  backExtension: { scheme: "core", options: [body("Superman")] },

  // Conditioning
  mountainClimbers: { scheme: "interval", options: [trx("sf-trx-mountain-climber"), body("Mountain_Climbers")] },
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

  // Mobility and stretching (warm-up / cool-down)
  shoulderCircles: { scheme: "interval", options: [body("Shoulder_Circles")] },
  standingHipCircles: { scheme: "interval", options: [body("Standing_Hip_Circles")] },
  hipCirclesProne: { scheme: "interval", options: [body("Hip_Circles_prone")] },
  hamstringStretch: { scheme: "hold", options: [body("Hamstring_Stretch")] },
  kneelingHipFlexor: { scheme: "hold", options: [body("Kneeling_Hip_Flexor")] },
  shoulderStretch: { scheme: "hold", options: [body("Shoulder_Stretch")] },
  sideNeckStretch: { scheme: "hold", options: [body("Side_Neck_Stretch")] },
  standingLateralStretch: { scheme: "hold", options: [body("Standing_Lateral_Stretch")] },
  adductorGroin: { scheme: "hold", options: [body("Adductor_Groin")] },
  childsPose: { scheme: "hold", options: [body("Childs_Pose")] },

  // Technique: boxing
  stanceFootwork: { scheme: "round", options: [body("sf-boxing-stance-footwork")] },
  jab: { scheme: "technique", options: [body("sf-jab")] },
  cross: { scheme: "technique", options: [body("sf-cross")] },
  leadHook: { scheme: "technique", options: [body("sf-lead-hook")] },
  rearUppercut: { scheme: "technique", options: [body("sf-rear-uppercut")] },
  oneTwo: { scheme: "technique", options: [body("sf-one-two")] },
  oneTwoThree: { scheme: "technique", options: [body("sf-one-two-three")] },
  bodyHeadCombo: { scheme: "technique", options: [body("sf-body-head-combo")] },
  slip: { scheme: "technique", options: [body("sf-slip")] },
  rollUnder: { scheme: "technique", options: [body("sf-roll-under")] },
  parryCounter: { scheme: "technique", options: [body("sf-parry-counter")] },
  pivotStep: { scheme: "technique", options: [body("sf-pivot-step")] },

  // Technique: Muay Thai
  teep: { scheme: "technique", options: [body("sf-teep")] },
  roundhouseKick: { scheme: "technique", options: [body("sf-roundhouse-kick")] },
  lowKick: { scheme: "technique", options: [body("sf-low-kick")] },
  kneeStrike: { scheme: "technique", options: [body("sf-knee-strike")] },
  elbowStrike: { scheme: "technique", options: [body("sf-elbow-strike")] },
  kickCheck: { scheme: "technique", options: [body("sf-kick-check")] },
  clinchControl: { scheme: "technique", options: [body("sf-clinch-control")] },

  // Technique: wrestling, MMA, grappling
  levelChange: { scheme: "technique", options: [body("sf-level-change")] },
  doubleLeg: { scheme: "technique", options: [body("sf-double-leg")] },
  singleLeg: { scheme: "technique", options: [body("sf-single-leg")] },
  sitOut: { scheme: "technique", options: [body("sf-sit-out")] },
  guardRetention: { scheme: "round", options: [body("sf-guard-retention")] },
  granbyRoll: { scheme: "technique", options: [body("sf-granby-roll")] },
  kneeSlidePass: { scheme: "technique", options: [body("sf-knee-slide-pass")] },
  hipBumpSweep: { scheme: "technique", options: [body("sf-guard-pull-and-sweep")] },
  wallHipDrive: { scheme: "technique", options: [body("sf-wall-sit-hip-drive")] },
  strikeToTakedown: { scheme: "technique", options: [body("sf-strike-to-takedown")] },
  getUpAndStrike: { scheme: "technique", options: [body("sf-get-up-and-strike")] },

  // Technique, second batch
  rearHook: { scheme: "technique", options: [body("sf-rear-hook")] },
  leadUppercut: { scheme: "technique", options: [body("sf-lead-uppercut")] },
  doubleJabCross: { scheme: "technique", options: [body("sf-double-jab-cross")] },
  jabBodyCrossHead: { scheme: "technique", options: [body("sf-jab-body-cross-head")] },
  pullCounter: { scheme: "technique", options: [body("sf-pull-counter")] },
  checkHook: { scheme: "technique", options: [body("sf-check-hook")] },
  lateralFootwork: { scheme: "round", options: [body("sf-lateral-footwork")] },
  shoulderRoll: { scheme: "technique", options: [body("sf-shoulder-roll")] },
  switchKick: { scheme: "technique", options: [body("sf-switch-kick")] },
  highKick: { scheme: "technique", options: [body("sf-high-kick")] },
  rearTeep: { scheme: "technique", options: [body("sf-rear-teep")] },
  diagonalElbow: { scheme: "technique", options: [body("sf-diagonal-elbow")] },
  catchAndSweep: { scheme: "technique", options: [body("sf-catch-and-sweep")] },
  clinchKneesAlternate: { scheme: "interval", options: [body("sf-clinch-knees-alternate")] },
  pummeling: { scheme: "round", options: [body("sf-pummeling-solo")] },
  bodyLockLift: { scheme: "technique", options: [body("sf-body-lock-lift")] },
  sprawlToStrikes: { scheme: "technique", options: [body("sf-sprawl-to-strikes")] },
  wallSprawlDrive: { scheme: "interval", options: [body("sf-wall-sprawl-drive")] },
  armbarSolo: { scheme: "technique", options: [body("sf-armbar-from-guard-solo")] },
  triangleSolo: { scheme: "technique", options: [body("sf-triangle-solo")] },
  sideControlEscape: { scheme: "technique", options: [body("sf-side-control-escape-solo")] },
  toreandoPass: { scheme: "technique", options: [body("sf-toreando-pass-solo")] },
  backTakeHipHeist: { scheme: "technique", options: [body("sf-back-take-hip-heist")] },
  turtleToStand: { scheme: "technique", options: [body("sf-turtle-to-stand")] },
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
  "boxing_technique",
  "boxing_defense",
  "thai_technique",
  "thai_kicks",
  "mma_technique",
  "grappling_technique",
  "boxing_technique_b",
  "boxing_defense_b",
  "thai_technique_b",
  "thai_kicks_b",
  "mma_technique_b",
  "grappling_technique_b",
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

  // Technique sessions: the drills come first, the round work applies them, a little core work closes the session
  boxing_technique: [
    ["stanceFootwork", 1],
    ["jab", 2],
    ["cross", 3],
    ["oneTwo", 4],
    ["leadHook", 5],
    ["oneTwoThree", 6],
    ["shadowBoxing", 7],
    ["bagPunches", 8],
    ["plank", 9],
  ],
  boxing_defense: [
    ["stanceFootwork", 2],
    ["slip", 1],
    ["rollUnder", 3],
    ["parryCounter", 4],
    ["pivotStep", 5],
    ["bodyHeadCombo", 6],
    ["rearUppercut", 7],
    ["shadowBoxing", 8],
    ["neckFrontBack", 9],
  ],
  thai_technique: [
    ["stanceFootwork", 3],
    ["teep", 1],
    ["roundhouseKick", 2],
    ["kneeStrike", 4],
    ["oneTwo", 5],
    ["elbowStrike", 6],
    ["shadowKickboxing", 7],
    ["bagKicks", 8],
    ["plank", 9],
  ],
  thai_kicks: [
    ["lowKick", 1],
    ["kickCheck", 2],
    ["roundhouseKick", 3],
    ["teep", 4],
    ["clinchControl", 5],
    ["kneeStrike", 6],
    ["bagKicks", 7],
    ["bagKnees", 8],
    ["sidePlank", 9],
  ],
  mma_technique: [
    ["levelChange", 1],
    ["doubleLeg", 2],
    ["strikeToTakedown", 3],
    ["singleLeg", 4],
    ["sprawl", 5],
    ["getUpAndStrike", 6],
    ["shadowMma", 7],
    ["groundAndPound", 8],
    ["plank", 9],
  ],
  grappling_technique: [
    ["guardRetention", 1],
    ["hipEscape", 2],
    ["hipBumpSweep", 3],
    ["kneeSlidePass", 4],
    ["sitOut", 5],
    ["wallHipDrive", 6],
    ["granbyRoll", 7],
    ["technicalStandUp", 8],
    ["bridge", 9],
  ],

  // Second-week variants of the technique sessions (see SESSION_VARIANTS)
  boxing_technique_b: [
    ["lateralFootwork", 1],
    ["doubleJabCross", 2],
    ["rearHook", 3],
    ["leadUppercut", 4],
    ["jabBodyCrossHead", 5],
    ["oneTwoThree", 6],
    ["shadowBoxing", 7],
    ["bagPunches", 8],
    ["airBike", 9],
  ],
  boxing_defense_b: [
    ["lateralFootwork", 2],
    ["pullCounter", 1],
    ["shoulderRoll", 3],
    ["checkHook", 4],
    ["slip", 5],
    ["parryCounter", 6],
    ["rearHook", 7],
    ["shadowBoxing", 8],
    ["neckSides", 9],
  ],
  thai_technique_b: [
    ["stanceFootwork", 3],
    ["rearTeep", 1],
    ["switchKick", 2],
    ["diagonalElbow", 4],
    ["oneTwoThree", 5],
    ["highKick", 6],
    ["shadowKickboxing", 7],
    ["bagKicks", 8],
    ["sidePlank", 9],
  ],
  thai_kicks_b: [
    ["catchAndSweep", 1],
    ["switchKick", 2],
    ["lowKick", 3],
    ["rearTeep", 4],
    ["clinchKneesAlternate", 5],
    ["highKick", 6],
    ["bagKicks", 7],
    ["bagKnees", 8],
    ["plank", 9],
  ],
  mma_technique_b: [
    ["pummeling", 1],
    ["bodyLockLift", 2],
    ["sprawlToStrikes", 3],
    ["wallSprawlDrive", 4],
    ["doubleLeg", 5],
    ["turtleToStand", 6],
    ["shadowMma", 7],
    ["groundAndPound", 8],
    ["neckFrontBack", 9],
  ],
  grappling_technique_b: [
    ["sideControlEscape", 1],
    ["armbarSolo", 2],
    ["triangleSolo", 3],
    ["toreandoPass", 4],
    ["backTakeHipHeist", 5],
    ["turtleToStand", 6],
    ["hipEscape", 7],
    ["bridge", 8],
    ["deadHang", 9],
  ],
};

/** On even weeks, these sessions are replaced by their variant so that the technique work keeps changing */
export const SESSION_VARIANTS: Partial<Record<SessionKind, SessionKind>> = {
  boxing_technique: "boxing_technique_b",
  boxing_defense: "boxing_defense_b",
  thai_technique: "thai_technique_b",
  thai_kicks: "thai_kicks_b",
  mma_technique: "mma_technique_b",
  grappling_technique: "grappling_technique_b",
};

/** Sessions of a training week, by priority: a plan with N sessions per week uses the first N entries. */
export const WEEKLY_PLANS = {
  fitness: ["full_body_a", "full_body_b", "conditioning", "upper", "lower", "full_body_c"],
  boxing: ["boxing_technique", "boxing_rounds", "boxing_defense", "boxing_power", "boxing_legs", "boxing_cardio"],
  muay_thai: ["thai_technique", "thai_rounds", "thai_kicks", "thai_legs", "thai_clinch", "thai_cardio"],
  mma: ["mma_technique", "mma_strength", "grappling_technique", "mma_conditioning", "mma_power", "mma_pull_grip"],
  grappling: [
    "grappling_technique",
    "grappling_pull_grip",
    "ground_movement",
    "grappling_hips",
    "grappling_conditioning",
    "grappling_push_neck",
  ],
} satisfies Record<string, SessionKind[]>;

/**
 * Warm-up and cool-down added around every session of a discipline (family "warmup"/"cooldown").
 * Warm-ups are rounds or intervals, cool-downs are static holds per side.
 */
export const WARM_UP: Record<string, Slot[]> = {
  fitness: [
    ["jumpRope", 1],
    ["shoulderCircles", 2],
    ["standingHipCircles", 3],
  ],
  boxing: [
    ["jumpRope", 1],
    ["shoulderCircles", 2],
    ["stanceFootwork", 3],
  ],
  muay_thai: [
    ["jumpRope", 1],
    ["standingHipCircles", 2],
    ["shadowKickboxing", 3],
  ],
  mma: [
    ["jumpRope", 1],
    ["standingHipCircles", 2],
    ["shadowMma", 3],
  ],
  grappling: [
    ["highKnees", 1],
    ["hipCirclesProne", 2],
    ["hipEscape", 3],
  ],
};
export const COOL_DOWN: Record<string, Slot[]> = {
  fitness: [
    ["hamstringStretch", 1],
    ["kneelingHipFlexor", 2],
    ["shoulderStretch", 3],
  ],
  boxing: [
    ["shoulderStretch", 1],
    ["sideNeckStretch", 2],
    ["standingLateralStretch", 3],
  ],
  muay_thai: [
    ["kneelingHipFlexor", 1],
    ["hamstringStretch", 2],
    ["adductorGroin", 3],
  ],
  mma: [
    ["kneelingHipFlexor", 1],
    ["shoulderStretch", 2],
    ["sideNeckStretch", 3],
  ],
  grappling: [
    ["childsPose", 1],
    ["adductorGroin", 2],
    ["sideNeckStretch", 3],
  ],
};

/** Every exercise reference used by the generator */
export function allExerciseRefs(): string[] {
  const refs = new Set<string>();
  for (const pattern of Object.values(PATTERNS) as Pattern[]) {
    for (const option of pattern.options) refs.add(option.ref);
  }
  return [...refs];
}

/** SahaFit drills (`sf-...`) used by the sessions of one discipline, technique sessions first, in template order */
export function drillRefsForDiscipline(discipline: keyof typeof WEEKLY_PLANS): string[] {
  const refs: string[] = [];
  const kinds = WEEKLY_PLANS[discipline] as SessionKind[];
  const withVariants = kinds.flatMap((kind) => [kind, SESSION_VARIANTS[kind]].filter((k): k is SessionKind => Boolean(k)));
  for (const kind of withVariants) {
    for (const [patternKey] of SESSION_TEMPLATES[kind]) {
      for (const option of (PATTERNS[patternKey] as Pattern).options) {
        if (option.ref.startsWith("sf-") && !refs.includes(option.ref)) refs.push(option.ref);
      }
    }
  }
  return refs;
}
