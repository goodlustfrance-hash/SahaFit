/**
 * Calendar helpers of the statistics, in local time: weeks start on Monday (same convention as the running totals).
 * On the server (API routes), local time is the time zone of the server.
 */

const DAY_MS = 86_400_000;

/** Milliseconds of a date given as an ISO string or a Date; NaN when missing or invalid. */
export function toTime(value: string | Date | null | undefined): number {
  if (value === null || value === undefined) return Number.NaN;
  return (value instanceof Date ? value : new Date(value)).getTime();
}

/** 00:00 local time of the day of `date`. */
export function dayStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Monday 00:00 local time of the week of `date`. */
export function mondayOf(date: Date): Date {
  const monday = dayStart(date);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

/** ISO 8601 week of `date` ("2026-W39"): the week belongs to the year of its Thursday. */
export function isoWeekLabel(date: Date): string {
  const thursday = dayStart(date);
  thursday.setDate(thursday.getDate() + 3 - ((thursday.getDay() + 6) % 7));
  const januaryFirst = new Date(thursday.getFullYear(), 0, 1);
  // Rounded: a daylight saving change makes one day 23 or 25 hours long
  const days = Math.round((thursday.getTime() - januaryFirst.getTime()) / DAY_MS);
  const week = 1 + Math.floor(days / 7);
  return `${thursday.getFullYear()}-W${week.toString().padStart(2, "0")}`;
}
