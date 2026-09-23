/**
 * Display formatting of running values. Display only: the model keeps full precision, rounding happens here.
 *
 * Every function returns "—" for a value that cannot be shown (null, NaN, Infinity, negative), never "NaN" or a
 * made-up number. Numbers use Intl.NumberFormat for the separators of the locale, always with Latin digits
 * (also in Arabic, like the rest of the app). Units stay as international symbols (km, m, km/h, kcal), as the app
 * already does for "kg", and are attached with a no-break space so that a value never wraps away from its unit.
 */

export const NO_VALUE = "—";

const NBSP = "\u00a0";
/** Absorbs floating point sums such as 4999.999999999 m that stand for 5000 m. */
const DISTANCE_EPSILON_M = 1e-6;

export interface ValueParts {
  value: string;
  unit: string;
}

const formatters = new Map<string, Intl.NumberFormat>();

function numberFormat(locale: string, fractionDigits: number): Intl.NumberFormat {
  const key = `${locale}|${fractionDigits}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    const options: Intl.NumberFormatOptions = {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
      numberingSystem: "latn",
    };
    try {
      formatter = new Intl.NumberFormat(locale, options);
    } catch {
      // Malformed locale tag: fall back rather than breaking the screen
      formatter = new Intl.NumberFormat("en", options);
    }
    formatters.set(key, formatter);
  }
  return formatter;
}

const isShowable = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

const pad2 = (value: number) => String(value).padStart(2, "0");

const withUnit = (parts: ValueParts | null) => (parts ? `${parts.value}${NBSP}${parts.unit}` : NO_VALUE);

/**
 * Distance split into value and unit: whole metres below 1 km ("850", "m"), kilometres with two decimals above
 * ("5,23", "km"). Truncated, not rounded: the display never shows a distance that has not been covered yet
 * (4 995 m is "4,99 km", not "5,00 km").
 */
export function distanceParts(meters: number | null | undefined, locale: string): ValueParts | null {
  if (!isShowable(meters)) return null;
  const wholeMeters = Math.floor(meters + DISTANCE_EPSILON_M);
  if (wholeMeters < 1000) return { value: numberFormat(locale, 0).format(wholeMeters), unit: "m" };
  const hundredthsOfKm = Math.floor((meters + DISTANCE_EPSILON_M) / 10);
  return { value: numberFormat(locale, 2).format(hundredthsOfKm / 100), unit: "km" };
}

/** "5,23 km" / "850 m" (French), "5.23 km" (English, Arabic with Latin digits). */
export function formatDistance(meters: number | null | undefined, locale: string): string {
  return withUnit(distanceParts(meters, locale));
}

/** Stopwatch style, truncated to the second: "1:02:03" from one hour, "12:34" below. */
export function formatDuration(ms: number | null | undefined): string {
  if (!isShowable(ms)) return NO_VALUE;
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0 ? `${hours}:${pad2(minutes)}:${pad2(seconds)}` : `${minutes}:${pad2(seconds)}`;
}

/**
 * Pace in minutes:seconds per km, rounded to the nearest second on the total so that 5:59.6 is "6:00", never
 * "5:60". A pace of zero or less has no meaning and is "—".
 */
export function formatPace(secPerKm: number | null | undefined): string {
  if (!isShowable(secPerKm) || secPerKm === 0) return NO_VALUE;
  const totalSeconds = Math.round(secPerKm);
  return `${Math.floor(totalSeconds / 60)}:${pad2(totalSeconds % 60)}`;
}

/** Speed given in m/s, shown in km/h with one decimal. 0 is a valid speed ("0,0 km/h"). */
export function speedKmhParts(mps: number | null | undefined, locale: string): ValueParts | null {
  if (!isShowable(mps)) return null;
  return { value: numberFormat(locale, 1).format(mps * 3.6), unit: "km/h" };
}

export function formatSpeedKmh(mps: number | null | undefined, locale: string): string {
  return withUnit(speedKmhParts(mps, locale));
}

/** Whole kilocalories. */
export function kcalParts(kcal: number | null | undefined, locale: string): ValueParts | null {
  if (!isShowable(kcal)) return null;
  return { value: numberFormat(locale, 0).format(kcal), unit: "kcal" };
}

export function formatKcal(kcal: number | null | undefined, locale: string): string {
  return withUnit(kcalParts(kcal, locale));
}
