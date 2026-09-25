/**
 * Display formats of the statistics. Dates go through Intl (dayjs only ships the fr and en locales, so Spanish,
 * Portuguese, Russian, Chinese and Arabic users saw English month names).
 */

const toDate = (value: string | Date) => (value instanceof Date ? value : new Date(value));

/** "22 sept." / "Sep 22": day and short month, in the language of the page. Empty for an invalid date. */
export function formatShortDay(value: string | Date, locale: string): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(date);
}

/** "22 septembre 2026" / "September 22, 2026". Empty for an invalid date. */
export function formatLongDay(value: string | Date, locale: string): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(date);
}

/** Seconds as a clock: "0:45", "3:20", "1:05:00". Negative or invalid values read as 0. */
export function formatClock(totalSeconds: number): string {
  const seconds = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.round(totalSeconds) : 0;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = (seconds % 60).toString().padStart(2, "0");
  return hours > 0 ? `${hours}:${minutes.toString().padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/** Training time in the language of the page: "45 min", "1 h 5 min", "2 ч 30 мин", "1小时5分钟". */
export function formatTrainingTime(totalMinutes: number, locale: string): string {
  const minutes = Number.isFinite(totalMinutes) && totalMinutes > 0 ? Math.round(totalMinutes) : 0;
  const unit = (value: number, name: "hour" | "minute") =>
    new Intl.NumberFormat(locale, { style: "unit", unit: name, unitDisplay: "short" }).format(value);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return unit(rest, "minute");
  return rest === 0 ? unit(hours, "hour") : `${unit(hours, "hour")} ${unit(rest, "minute")}`;
}
