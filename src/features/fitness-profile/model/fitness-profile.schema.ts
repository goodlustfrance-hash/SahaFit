import { z } from "zod";

export const ACCOUNT_TYPES = ["individual", "coach"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export const SEXES = ["male", "female", "other"] as const;
export const FITNESS_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export const GOALS = ["lose_weight", "build_muscle", "get_stronger", "improve_endurance", "stay_fit", "competition"] as const;
/** Same list as the program generator's (GENERATOR_DISCIPLINES): a discipline of the profile is one a program can be made for */
export const DISCIPLINES = ["fitness", "boxing", "mma", "muay_thai", "grappling", "pilates"] as const;
type Discipline = (typeof DISCIPLINES)[number];

/**
 * The known disciplines of a stored list, without repeats: a discipline this version does not know yet (sent by a newer
 * mobile app) is left out instead of emptying the whole list.
 */
const knownDisciplines = (value: unknown): unknown =>
  Array.isArray(value)
    ? [...new Set(value.filter((item): item is Discipline => (DISCIPLINES as readonly unknown[]).includes(item)))]
    : value;

const currentYear = new Date().getFullYear();

/**
 * Personal training profile of an individual user.
 * It is stored inside User.onboardingPreferences, next to the keys the mobile app already uses
 * (goals, fitnessLevel, equipment, muscles, duration, weeklyFrequency), so web and mobile share one format.
 */
export const fitnessProfileSchema = z.object({
  /** Chosen at sign-up: an individual trains alone, a coach builds programs for other people. */
  accountType: z.enum(ACCOUNT_TYPES),
  sex: z.enum(SEXES).nullable(),
  birthYear: z
    .number()
    .int()
    .min(currentYear - 100)
    .max(currentYear - 10)
    .nullable(),
  heightCm: z.number().min(100).max(250).nullable(),
  weightKg: z.number().min(30).max(300).nullable(),
  fitnessLevel: z.enum(FITNESS_LEVELS).nullable(),
  goal: z.enum(GOALS).nullable(),
  disciplines: z.array(z.enum(DISCIPLINES)).max(DISCIPLINES.length),
  weeklyFrequency: z.number().int().min(1).max(7),
  duration: z.number().int().min(10).max(180).nullable(),
  /** Height, weight and sex are personal data: they are only stored with the user's explicit consent. */
  healthDataConsent: z.boolean(),
});

export type FitnessProfile = z.infer<typeof fitnessProfileSchema>;

export const emptyFitnessProfile: FitnessProfile = {
  accountType: "individual",
  sex: null,
  birthYear: null,
  heightCm: null,
  weightKg: null,
  fitnessLevel: null,
  goal: null,
  disciplines: [],
  weeklyFrequency: 3,
  duration: 45,
  healthDataConsent: false,
};

/** Reads a profile from the raw JSON column, ignoring unknown or invalid values. */
export function parseFitnessProfile(raw: unknown): FitnessProfile {
  if (!raw || typeof raw !== "object") return emptyFitnessProfile;
  const source = raw as Record<string, unknown>;
  const candidate = {
    ...emptyFitnessProfile,
    ...source,
    goal: source.goal ?? (Array.isArray(source.goals) ? source.goals[0] : null) ?? null,
    disciplines: knownDisciplines(source.disciplines ?? emptyFitnessProfile.disciplines),
  };
  const parsed = fitnessProfileSchema.safeParse(candidate);
  if (parsed.success) return parsed.data;

  // Keep every valid field instead of dropping the whole profile
  const result: Record<string, unknown> = { ...emptyFitnessProfile };
  for (const key of Object.keys(fitnessProfileSchema.shape) as Array<keyof FitnessProfile>) {
    const field = fitnessProfileSchema.shape[key].safeParse(candidate[key]);
    if (field.success) result[key] = field.data;
  }
  return result as FitnessProfile;
}

export function isFitnessProfileComplete(profile: FitnessProfile): boolean {
  return Boolean(profile.fitnessLevel && profile.goal && profile.disciplines.length > 0);
}
