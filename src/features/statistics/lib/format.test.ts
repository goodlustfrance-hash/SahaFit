import { describe, expect, it } from "vitest";

import { formatClock, formatLongDay, formatShortDay, formatTrainingTime } from "./format";

describe("formatClock", () => {
  it("formats seconds as m:ss, then h:mm:ss", () => {
    expect(formatClock(45)).toBe("0:45");
    expect(formatClock(200)).toBe("3:20");
    expect(formatClock(3600 + 5 * 60)).toBe("1:05:00");
  });

  it("reads invalid or negative values as 0", () => {
    expect(formatClock(Number.NaN)).toBe("0:00");
    expect(formatClock(-30)).toBe("0:00");
    expect(formatClock(Infinity)).toBe("0:00");
  });
});

describe("formatShortDay / formatLongDay", () => {
  const date = new Date(2026, 8, 22, 12);

  it("uses the language of the page, not only French and English", () => {
    expect(formatShortDay(date, "en")).toBe("Sep 22");
    expect(formatShortDay(date, "fr")).toMatch(/^22 sept/);
    // Month names in Cyrillic for Russian (dayjs fell back to English)
    expect(formatShortDay(date, "ru")).toMatch(/сент/);
    expect(formatShortDay(date, "es")).toMatch(/sept/);
    expect(formatLongDay(date, "en")).toBe("September 22, 2026");
  });

  it("returns an empty label for an invalid date", () => {
    expect(formatShortDay("not a date", "en")).toBe("");
    expect(formatLongDay("not a date", "fr")).toBe("");
  });
});

describe("formatTrainingTime", () => {
  // Intl separates numbers and units with no-break spaces
  const time = (minutes: number, locale: string) => formatTrainingTime(minutes, locale).replace(/\s/g, " ");

  it("writes hours and minutes with the units of the page language", () => {
    expect(time(45, "fr")).toBe("45 min");
    expect(time(65, "fr")).toBe("1 h 5 min");
    expect(time(120, "fr")).toBe("2 h");
    expect(time(150, "ru")).toBe("2 ч 30 мин");
    expect(time(0, "en")).toBe("0 min");
  });

  it("reads invalid or negative values as 0", () => {
    expect(time(Number.NaN, "en")).toBe("0 min");
    expect(time(-5, "en")).toBe("0 min");
  });
});
