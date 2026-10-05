import { z } from "zod";

import {
  EQUIPMENT_TIERS,
  OPTION_LEVELS,
  PATTERNS,
  SESSION_TEMPLATES,
  SESSION_VARIANTS,
  WARM_UP,
  COOL_DOWN,
  WEEKLY_PLANS,
  type EquipmentTier,
  type ExerciseOption,
  type Pattern,
  type PatternKey,
  type Scheme,
  type SessionKind,
  type Slot,
} from "./generator-templates";

import type { ExerciseBlock } from "./exercise-blocks";

export const GENERATOR_DISCIPLINES = ["fitness", "boxing", "mma", "muay_thai", "grappling", "pilates"] as const;
export const GENERATOR_LEVELS = OPTION_LEVELS;
export const GENERATOR_GOALS = ["lose_weight", "build_muscle", "get_stronger", "improve_endurance", "stay_fit", "competition"] as const;
export const GENERATOR_WEEKS = [4, 6, 8, 12] as const;
export const GENERATOR_DURATIONS = [20, 30, 45, 60, 75, 90] as const;
/** More goals than this pull a program in too many directions */
export const MAX_GENERATOR_GOALS = 3;

export type GeneratorGoal = (typeof GENERATOR_GOALS)[number];

export const generatorInputSchema = z.object({
  discipline: z.enum(GENERATOR_DISCIPLINES),
  level: z.enum(GENERATOR_LEVELS),
  /** One to three goals, the first chosen first: the sets and reps blend them, each can add a finisher */
  goals: z.array(z.enum(GENERATOR_GOALS)).min(1).max(MAX_GENERATOR_GOALS),
  sessionsPerWeek: z.number().int().min(2).max(6),
  sessionMinutes: z.number().int().min(20).max(90),
  weeks: z.number().int().min(4).max(12),
  equipment: z.enum(EQUIPMENT_TIERS),
  /** Optional custom name, e.g. the client's name for a coach */
  title: z.string().trim().max(60).optional(),
});

export type GeneratorInput = z.infer<typeof generatorInputSchema>;

export interface PlanSet {
  types: Array<"TIME" | "WEIGHT" | "REPS">;
  valuesInt: number[];
  valuesSec: number[];
  units: Array<"kg">;
}

export interface PlanExercise {
  ref: string;
  scheme: Scheme;
  block: ExerciseBlock;
  sets: PlanSet[];
}

export interface PlanSession {
  kind: SessionKind;
  sessionNumber: number;
  estimatedMinutes: number;
  exercises: PlanExercise[];
}

export interface PlanWeek {
  weekNumber: number;
  /** 0 to 3: position in the 4-week progression cycle */
  phase: number;
  sessions: PlanSession[];
}

/** Which option tiers each equipment choice may use; straps never bring dumbbells or machines with them */
const ALLOWED_TIERS: Record<EquipmentTier, EquipmentTier[]> = {
  bodyweight: ["bodyweight"],
  home: ["bodyweight", "home"],
  gym: ["bodyweight", "home", "gym"],
  trx: ["bodyweight", "trx"],
};

interface Dose {
  sets: number;
  reps?: number;
  seconds?: number;
}

function baseDose(scheme: Scheme, goal: GeneratorGoal, level: GeneratorInput["level"]): Dose {
  const beginner = level === "beginner";
  const advanced = level === "advanced";

  switch (scheme) {
    case "main": {
      const byGoal: Record<GeneratorGoal, Dose> = {
        get_stronger: { sets: 5, reps: 5 },
        competition: { sets: 4, reps: 6 },
        build_muscle: { sets: 4, reps: 10 },
        lose_weight: { sets: 3, reps: 12 },
        improve_endurance: { sets: 3, reps: 15 },
        stay_fit: { sets: 3, reps: 10 },
      };
      const dose = byGoal[goal];
      // Beginners learn the movement with more reps and fewer sets
      return {
        sets: Math.max(2, dose.sets + (advanced ? 1 : beginner ? -1 : 0)),
        reps: beginner ? Math.max(dose.reps ?? 0, 8) : dose.reps,
      };
    }
    case "accessory": {
      const reps =
        goal === "get_stronger" ? 8 : goal === "competition" ? 10 : goal === "lose_weight" || goal === "improve_endurance" ? 15 : 12;
      return { sets: beginner ? 2 : 3, reps };
    }
    case "power":
      return { sets: beginner ? 3 : 4, reps: advanced ? 6 : 5 };
    case "core":
      return { sets: beginner ? 2 : 3, reps: goal === "lose_weight" || goal === "improve_endurance" ? 20 : 15 };
    case "hold":
      return { sets: 3, seconds: beginner ? 20 : advanced ? 45 : 30 };
    case "interval": {
      const long = goal === "lose_weight" || goal === "improve_endurance" || goal === "competition";
      return { sets: long ? 4 : 3, seconds: (beginner ? 20 : advanced ? 40 : 30) + (long ? 10 : 0) };
    }
    case "round":
      // A striking session holds up to five round drills: two or three rounds of each already fill the session
      return { sets: advanced ? 3 : 2, seconds: beginner ? 120 : goal === "competition" || advanced ? 180 : 150 };
    case "technique":
      // Repetitions per side; the note tells the user to do both sides
      return { sets: 3, reps: beginner ? 8 : advanced ? 12 : 10 };
    case "control":
      // Pilates: few slow repetitions, the quality of each one counts more than the number
      return { sets: beginner ? 2 : 3, reps: beginner ? 6 : advanced ? 10 : 8 };
  }
}

/** The chosen goals without repeats, in the order they were picked */
export const goalsOf = (input: Pick<GeneratorInput, "goals">): GeneratorGoal[] => [...new Set(input.goals)];

/** Several goals meet halfway: average sets, reps and seconds (a single goal keeps its own dose). */
function blendedDose(scheme: Scheme, input: GeneratorInput): Dose {
  const doses = goalsOf(input).map((goal) => baseDose(scheme, goal, input.level));
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const [first] = doses;
  return {
    sets: Math.round(mean(doses.map((dose) => dose.sets))),
    ...(first.reps !== undefined ? { reps: Math.round(mean(doses.map((dose) => dose.reps ?? 0))) } : {}),
    ...(first.seconds !== undefined ? { seconds: Math.round(mean(doses.map((dose) => dose.seconds ?? 0)) / 5) * 5 } : {}),
  };
}

/**
 * A short finisher at the end of the work of the day, so that a goal also shows in the exercises and not only in the
 * sets: conditioning to lose weight or build endurance, sprawls and ropes for a competition, carries for strength.
 * The chosen goals take turns from one session to the next.
 */
const GOAL_FINISHERS: Partial<Record<GeneratorGoal, PatternKey[]>> = {
  lose_weight: ["burpees", "mountainClimbers", "starJumps"],
  improve_endurance: ["highKnees", "starJumps", "crawl"],
  competition: ["sprawl", "battleRopes", "burpees"],
  get_stronger: ["carry"],
};
/** Sessions shorter than this keep their time for the main work */
const FINISHER_MIN_MINUTES = 30;
/** Pilates sessions keep their calm and their mat: no burpees or battle ropes at the end */
const NO_FINISHER: ReadonlyArray<GeneratorInput["discipline"]> = ["pilates"];

/**
 * Pilates is done on a mat: whatever equipment was chosen, its programs list no dumbbells or machines (its moves only
 * have bodyweight options anyway).
 */
export const equipmentFor = (input: Pick<GeneratorInput, "discipline" | "equipment">): EquipmentTier =>
  input.discipline === "pilates" ? "bodyweight" : input.equipment;

/** Whether the member's level reaches the option (harder Pilates versions are kept for the levels above beginner) */
const levelAllows = (option: ExerciseOption, level: GeneratorInput["level"]) =>
  !option.minLevel || OPTION_LEVELS.indexOf(level) >= OPTION_LEVELS.indexOf(option.minLevel);

/** Progressive overload over a 4-week cycle, then the cycle restarts slightly higher. */
function progress(dose: Dose, scheme: Scheme, weekNumber: number): Dose {
  const phase = (weekNumber - 1) % 4;
  const cycle = Math.floor((weekNumber - 1) / 4);
  const next = { ...dose };

  if (scheme === "round") {
    // Longer rounds first, then one more round for the last two weeks of the cycle
    if (phase >= 1) next.seconds = (next.seconds ?? 0) + 30;
    if (phase >= 2) next.sets += 1;
    next.sets = Math.min(4, next.sets + cycle);
    next.seconds = Math.min(180, next.seconds ?? 0);
    return next;
  }

  if (next.seconds !== undefined) {
    if (phase === 1 || phase === 3) next.seconds += 5;
    if (phase >= 2) next.sets += 1;
    next.seconds = Math.min(60, next.seconds + cycle * 5);
    return next;
  }

  const reps = next.reps ?? 10;
  const repStep = reps >= 10 ? 2 : 1;
  if (phase === 1 || phase === 3) next.reps = reps + repStep;
  if (phase >= 2 && (scheme === "main" || scheme === "power")) next.sets += 1;
  if (phase >= 2 && scheme !== "main" && scheme !== "power") next.reps = (next.reps ?? reps) + repStep;
  if (cycle > 0 && scheme !== "power") next.reps = (next.reps ?? reps) + cycle;
  // 17 or 19 reps read oddly: high-rep targets are rounded up to an even number
  if (next.reps !== undefined && next.reps !== reps && next.reps >= 10) next.reps = Math.ceil(next.reps / 2) * 2;
  return next;
}

function toSets(dose: Dose, loaded: boolean): PlanSet[] {
  return Array.from({ length: dose.sets }, () => {
    if (dose.seconds !== undefined) {
      return { types: ["TIME"], valuesInt: [Math.floor(dose.seconds / 60)], valuesSec: [dose.seconds % 60], units: [] } satisfies PlanSet;
    }
    return loaded
      ? ({ types: ["REPS", "WEIGHT"], valuesInt: [dose.reps ?? 10, 0], valuesSec: [], units: ["kg", "kg"] } satisfies PlanSet)
      : ({ types: ["REPS"], valuesInt: [dose.reps ?? 10], valuesSec: [], units: [] } satisfies PlanSet);
  });
}

/** Number of exercises that fit in a session of the given length */
export function exerciseCountFor(minutes: number): number {
  if (minutes <= 20) return 4;
  if (minutes <= 30) return 5;
  if (minutes <= 45) return 6;
  if (minutes <= 60) return 7;
  if (minutes <= 75) return 8;
  return 9;
}

/**
 * Builds the full plan: weeks, sessions, exercises, sets and reps.
 * `isAvailable` tells whether an exercise reference exists in the database, so a missing exercise never breaks a program.
 */
export function buildProgramPlan(input: GeneratorInput, isAvailable: (ref: string) => boolean = () => true): PlanWeek[] {
  const kinds = WEEKLY_PLANS[input.discipline].slice(0, input.sessionsPerWeek) as SessionKind[];
  const wanted = exerciseCountFor(input.sessionMinutes);
  const allowed = ALLOWED_TIERS[equipmentFor(input)];
  const usable = (option: ExerciseOption, used: Set<string>) =>
    allowed.includes(option.tier) && levelAllows(option, input.level) && !used.has(option.ref) && isAvailable(option.ref);

  const weeks: PlanWeek[] = [];
  for (let weekNumber = 1; weekNumber <= input.weeks; weekNumber++) {
    const sessions = kinds.map((baseKind, index): PlanSession => {
      // Even weeks use the second technique session so that the drills keep changing
      const kind = weekNumber % 2 === 0 ? (SESSION_VARIANTS[baseKind] ?? baseKind) : baseKind;
      const slots = SESSION_TEMPLATES[kind];
      const used = new Set<string>();

      // Warm-up before, cool-down after: short, fixed, and never counted in the exercise budget
      const resolveBlock = (slots: Slot[], block: ExerciseBlock, seconds: number, sets: number): PlanExercise[] =>
        slots.flatMap(([patternKey]) => {
          const option = (PATTERNS[patternKey] as Pattern).options.find((o) => usable(o, used));
          if (!option) return [];
          used.add(option.ref);
          return [{ ref: option.ref, scheme: (PATTERNS[patternKey] as Pattern).scheme, block, sets: toSets({ sets, seconds }, false) }];
        });
      const warmUp = resolveBlock(WARM_UP[input.discipline] ?? [], "warmup", input.sessionMinutes >= 45 ? 120 : 60, 1);
      const coolDown = resolveBlock(COOL_DOWN[input.discipline] ?? [], "cooldown", 30, 2);

      // Resolve every slot first, then keep the most important ones, in the order of the template
      const resolved = slots
        .map(([patternKey, priority], order) => {
          const pattern: Pattern = PATTERNS[patternKey];
          const option = pattern.options.find((o) => usable(o, used));
          if (!option) return null;
          used.add(option.ref);
          return { option, scheme: pattern.scheme, priority, order };
        })
        .filter((slot): slot is NonNullable<typeof slot> => slot !== null);

      const kept = [...resolved]
        .sort((a, b) => a.priority - b.priority)
        .slice(0, wanted)
        .sort((a, b) => a.order - b.order);

      const turn = index + weekNumber - 1;
      const finisherGoals = NO_FINISHER.includes(input.discipline) ? [] : goalsOf(input).filter((goal) => GOAL_FINISHERS[goal]);
      const finisherGoal = finisherGoals.length > 0 ? finisherGoals[turn % finisherGoals.length] : null;
      const finisherPatterns = (finisherGoal && GOAL_FINISHERS[finisherGoal]) || [];
      const finisher =
        input.sessionMinutes >= FINISHER_MIN_MINUTES
          ? finisherPatterns
              .map((_, step) => finisherPatterns[(turn + step) % finisherPatterns.length])
              .map((patternKey) => {
                const pattern: Pattern = PATTERNS[patternKey];
                const option = pattern.options.find((o) => usable(o, used));
                return option ? { option, scheme: pattern.scheme } : null;
              })
              .find((choice) => choice !== null)
          : undefined;

      return {
        kind,
        sessionNumber: index + 1,
        estimatedMinutes: input.sessionMinutes,
        exercises: [
          ...warmUp,
          ...[...kept, ...(finisher ? [finisher] : [])].map(({ option, scheme }) => ({
            ref: option.ref,
            scheme,
            block: "main" as const,
            sets: toSets(progress(blendedDose(scheme, input), scheme, weekNumber), Boolean(option.loaded)),
          })),
          ...coolDown,
        ],
      };
    });

    weeks.push({ weekNumber, phase: (weekNumber - 1) % 4, sessions });
  }

  return weeks;
}
