/**
 * What a pulse means, for the recap shown after a measurement: at rest, the band it falls in for the person's age and
 * sex (common fitness reference chart, indicative); during an effort, the training zone it is in and the calories it
 * burns (Keytel et al., 2005). Pure functions.
 */

export type Sex = "male" | "female" | "other" | null;

export const RESTING_BANDS = ["athlete", "excellent", "good", "above_average", "average", "below_average", "poor"] as const;
export type RestingBand = (typeof RESTING_BANDS)[number];

/** Upper bound (bpm, included) of each band but the last, by age group: athlete … below average. */
const MALE_LIMITS: Record<string, number[]> = {
  "18-25": [55, 61, 65, 69, 73, 81],
  "26-35": [54, 61, 65, 70, 74, 81],
  "36-45": [56, 62, 66, 70, 75, 82],
  "46-55": [57, 63, 67, 71, 76, 83],
  "56-65": [56, 61, 67, 71, 75, 81],
  "65+": [55, 61, 65, 69, 73, 79],
};
const FEMALE_LIMITS: Record<string, number[]> = {
  "18-25": [60, 65, 69, 73, 78, 84],
  "26-35": [59, 64, 68, 72, 76, 82],
  "36-45": [59, 64, 69, 73, 78, 84],
  "46-55": [60, 65, 69, 73, 77, 83],
  "56-65": [59, 64, 68, 73, 77, 83],
  "65+": [59, 64, 68, 72, 76, 84],
};

export function ageGroup(age: number): string {
  if (age <= 25) return "18-25";
  if (age <= 35) return "26-35";
  if (age <= 45) return "36-45";
  if (age <= 55) return "46-55";
  if (age <= 65) return "56-65";
  return "65+";
}

/** Band limits for the person: the male or female chart, or between the two when the sex is not given. */
export function restingLimits(age: number, sex: Sex): number[] {
  const group = ageGroup(age);
  if (sex === "male") return MALE_LIMITS[group];
  if (sex === "female") return FEMALE_LIMITS[group];
  return MALE_LIMITS[group].map((limit, index) => Math.round((limit + FEMALE_LIMITS[group][index]) / 2));
}

export interface RestingAssessment {
  band: RestingBand;
  /** Index of the band, 0 (athlete) to 6 (poor). */
  level: number;
  limits: number[];
  group: string;
  /** Out of the usual range: below 40 or above 100 bpm at rest, worth a doctor's advice if it lasts. */
  flag: "low" | "high" | null;
}

export function assessRestingHeartRate(bpm: number, age: number, sex: Sex): RestingAssessment {
  const limits = restingLimits(age, sex);
  const found = limits.findIndex((limit) => bpm <= limit);
  const level = found === -1 ? limits.length : found;
  return { band: RESTING_BANDS[level], level, limits, group: ageGroup(age), flag: bpm < 40 ? "low" : bpm > 100 ? "high" : null };
}

export interface EffortAssessment {
  /** Index of the zone the pulse is in; -1 below the first zone, zones.length above the maximum. */
  zone: number;
  percentOfMax: number;
}

/** The zone of an effort pulse, zones in order (each from its minHR to the next one's). */
export function assessEffort(bpm: number, maxHeartRate: number, zones: readonly { minHR: number; maxHR: number }[]): EffortAssessment {
  const percentOfMax = Math.round((bpm / maxHeartRate) * 100);
  if (zones.length === 0 || bpm < zones[0].minHR) return { zone: -1, percentOfMax };
  if (bpm > maxHeartRate) return { zone: zones.length, percentOfMax };
  let zone = 0;
  zones.forEach((candidate, index) => {
    if (bpm >= candidate.minHR) zone = index;
  });
  return { zone, percentOfMax };
}

/** Pulse from which the calories are estimated: under it the equation is not meant for (an effort too light, or rest). */
export const KCAL_MIN_BPM = 90;

/**
 * Energy burned per minute at a pulse (Keytel et al., 2005), from the weight (kg) and age; between the male and female
 * equations when the sex is not given. Meant for an effort (a pulse of KCAL_MIN_BPM or more).
 */
export function keytelKcalPerMinute(bpm: number, weightKg: number, age: number, sex: Sex): number {
  const male = (-55.0969 + 0.6309 * bpm + 0.1988 * weightKg + 0.2017 * age) / 4.184;
  const female = (-20.4022 + 0.4472 * bpm - 0.1263 * weightKg + 0.074 * age) / 4.184;
  const kcal = sex === "male" ? male : sex === "female" ? female : (male + female) / 2;
  return Math.max(0, kcal);
}

/** Body mass index, rounded to one decimal. */
export const bodyMassIndex = (heightCm: number, weightKg: number) => Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;
