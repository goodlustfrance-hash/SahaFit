/**
 * Small number formats of the run screens that format.ts does not cover (counts, percentages, accuracy), with Latin
 * digits in every language. Every function returns "—" for a value that cannot be shown.
 */
import { NO_VALUE } from "../../model/format";

const formatters = new Map<string, Intl.NumberFormat>();

function numberFormat(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat(locale, { ...options, numberingSystem: "latn" });
    } catch {
      formatter = new Intl.NumberFormat("en", { ...options, numberingSystem: "latn" });
    }
    formatters.set(key, formatter);
  }
  return formatter;
}

const isShowable = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Whole number ("1 234"). Rounded down: a count is never shown higher than it is. */
export function formatCount(value: number | null | undefined, locale: string): string {
  return isShowable(value) ? numberFormat(locale, { maximumFractionDigits: 0 }).format(Math.floor(value)) : NO_VALUE;
}

/** Ratio 0..1 as a whole percentage, rounded down so that 99.6 % is never shown as a complete 100 %. */
export function formatRatioPercent(ratio: number | null | undefined, locale: string): string {
  if (!isShowable(ratio)) return NO_VALUE;
  const clamped = Math.min(ratio, 1);
  return numberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(Math.floor(clamped * 100 + 1e-9) / 100);
}

/** Metres with no decimal ("12"), rounded to the nearest metre (accuracy, elevation). */
export function formatMeters(value: number | null | undefined, locale: string): string {
  return isShowable(value) ? numberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(value)) : NO_VALUE;
}

/** Decimal number with up to `digits` fraction digits (weight). */
export function formatDecimal(value: number | null | undefined, locale: string, digits = 1): string {
  return isShowable(value) ? numberFormat(locale, { maximumFractionDigits: digits }).format(value) : NO_VALUE;
}

/**
 * Parses a distance typed by the runner in km, with a dot or a comma as decimal separator ("5,2", "5.2", " 10 ").
 * Null when it is not a plain positive number.
 */
export function parseKilometres(text: string): number | null {
  const normalized = text.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}
