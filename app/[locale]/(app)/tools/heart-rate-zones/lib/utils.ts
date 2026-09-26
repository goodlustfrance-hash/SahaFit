import { TFunction } from "locales/client";

export interface HeartRateZone {
  key: ZoneKey;
  name: string;
  minHR: number;
  maxHR: number;
  /** Intensity range of the zone, in % of the maximum heart rate (or of the heart rate reserve with a resting pulse). */
  low: number;
  high: number;
  emoji: string;
  color: string;
  barColor: string;
  bgColor: string;
  description: string;
}

export interface HeartRateResults {
  maxHeartRate: number;
  /** Set when the zones use the resting pulse (Karvonen: rest + % × (max − rest)). */
  restingHeartRate: number | null;
  zones: HeartRateZone[];
}

export type ZoneKey = "warm_up" | "fat_burn" | "aerobic" | "anaerobic" | "vo2_max";

// Literal class names (Tailwind only generates the classes it finds written out)
const ZONES: { key: ZoneKey; low: number; high: number; emoji: string; color: string; barColor: string; bgColor: string }[] = [
  { key: "warm_up", low: 50, high: 60, emoji: "🚶", color: "text-amber-600", barColor: "bg-amber-600", bgColor: "bg-amber-100" },
  { key: "fat_burn", low: 60, high: 70, emoji: "🔥", color: "text-green-600", barColor: "bg-green-600", bgColor: "bg-green-100" },
  { key: "aerobic", low: 70, high: 80, emoji: "🏃", color: "text-yellow-600", barColor: "bg-yellow-600", bgColor: "bg-yellow-100" },
  { key: "anaerobic", low: 80, high: 90, emoji: "💪", color: "text-orange-600", barColor: "bg-orange-600", bgColor: "bg-orange-100" },
  { key: "vo2_max", low: 90, high: 100, emoji: "🚀", color: "text-red-600", barColor: "bg-red-600", bgColor: "bg-red-100" },
];

/** Resting pulses the Karvonen formula accepts (below the maximum, within what a person at rest can have). */
export const RESTING_HEART_RATE_RANGE = { min: 30, max: 120 } as const;

export function isValidRestingHeartRate(value: number | null | undefined, maxHeartRate: number): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= RESTING_HEART_RATE_RANGE.min &&
    value <= RESTING_HEART_RATE_RANGE.max &&
    value < maxHeartRate
  );
}

/** Zones from the age (220 − age), or with a resting pulse the Karvonen zones (heart rate reserve). */
export function calculateHeartRateZones(age: number, t: TFunction, restingHeartRate: number | null = null): HeartRateResults {
  const maxHeartRate = 220 - age;
  const rest = isValidRestingHeartRate(restingHeartRate, maxHeartRate) ? restingHeartRate : null;
  const at = (percent: number) =>
    Math.round(rest === null ? maxHeartRate * (percent / 100) : rest + (maxHeartRate - rest) * (percent / 100));

  const zones = ZONES.map(({ key, low, high, ...style }) => ({
    ...style,
    key,
    low,
    high,
    name: t(`tools.heart-rate-zones.zones.${key}.name`),
    description: t(`tools.heart-rate-zones.zones.${key}.description`),
    minHR: at(low),
    maxHR: at(high),
  }));

  return { maxHeartRate, restingHeartRate: rest, zones };
}
