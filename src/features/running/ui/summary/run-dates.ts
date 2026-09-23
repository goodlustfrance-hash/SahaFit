/**
 * Dates and times of runs, in the local time of the device, with Latin digits in every language (like format.ts).
 * Every function returns "—" for a missing or invalid time instead of "Invalid Date".
 */
import { NO_VALUE } from "../../model/format";

const formatters = new Map<string, Intl.DateTimeFormat>();

function dateTimeFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat(locale, { ...options, numberingSystem: "latn" });
    } catch {
      formatter = new Intl.DateTimeFormat("en", { ...options, numberingSystem: "latn" });
    }
    formatters.set(key, formatter);
  }
  return formatter;
}

const isTime = (ms: number | null | undefined): ms is number => typeof ms === "number" && Number.isFinite(ms) && !Number.isNaN(new Date(ms).getTime());

const format = (ms: number | null | undefined, locale: string, options: Intl.DateTimeFormatOptions) =>
  isTime(ms) ? dateTimeFormat(locale, options).format(new Date(ms)) : NO_VALUE;

/** "mer. 23 sept. 2026" */
export const formatRunDate = (ms: number | null | undefined, locale: string) =>
  format(ms, locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** "23 sept." (current year omitted by the caller when useful) */
export const formatShortDate = (ms: number | null | undefined, locale: string) => format(ms, locale, { day: "numeric", month: "short" });

/** "23 septembre 2026" */
export const formatLongDate = (ms: number | null | undefined, locale: string) =>
  format(ms, locale, { day: "numeric", month: "long", year: "numeric" });

/** "07:15" */
export const formatTimeOfDay = (ms: number | null | undefined, locale: string) => format(ms, locale, { hour: "2-digit", minute: "2-digit" });

/** "sept. 2026" */
export const formatMonth = (ms: number | null | undefined, locale: string) => format(ms, locale, { month: "short", year: "2-digit" });

/** Local date and time for file names: "2026-09-23-0715". */
export function fileTimestamp(ms: number | null | undefined): string {
  if (!isTime(ms)) return "undated";
  const date = new Date(ms);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}
