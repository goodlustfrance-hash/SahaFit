import { describe, expect, it } from "vitest";

import { isClientUsageEvent, normalizeUsageLabel, usageDay } from "./usage-events";

describe("usage events", () => {
  it("accepts only the events a page may send", () => {
    for (const event of ["visit", "guest_start", "guest_finish", "paywall", "offers"]) expect(isClientUsageEvent(event)).toBe(true);
    // Counted by the server itself: anybody could send them to the endpoint
    expect(isClientUsageEvent("signup")).toBe(false);
    expect(isClientUsageEvent("signup_source")).toBe(false);
    expect(isClientUsageEvent("VISIT")).toBe(false);
    expect(isClientUsageEvent(undefined)).toBe(false);
  });
});

describe("normalizeUsageLabel", () => {
  it("keeps a short lower case label, and lowers the case", () => {
    expect(normalizeUsageLabel("instagram")).toBe("instagram");
    expect(normalizeUsageLabel("  Google.com ")).toBe("google.com");
    expect(normalizeUsageLabel("coach_marie-2026")).toBe("coach_marie-2026");
    expect(normalizeUsageLabel("a".repeat(40))).toBe("a".repeat(40));
  });

  it("never keeps a free text: other characters or more than 40 make it 'other'", () => {
    expect(normalizeUsageLabel("Facebook Ads")).toBe("other");
    expect(normalizeUsageLabel("jean.dupont@gmail.com")).toBe("other");
    expect(normalizeUsageLabel("é")).toBe("other");
    expect(normalizeUsageLabel("a".repeat(41))).toBe("other");
    expect(normalizeUsageLabel(42)).toBe("other");
  });

  it("leaves nothing as nothing", () => {
    expect(normalizeUsageLabel("")).toBe("");
    expect(normalizeUsageLabel("   ")).toBe("");
    expect(normalizeUsageLabel(undefined)).toBe("");
    expect(normalizeUsageLabel(null)).toBe("");
  });
});

describe("usageDay", () => {
  it("is the UTC date", () => {
    expect(usageDay(new Date("2026-10-21T23:30:00Z"))).toBe("2026-10-21");
    expect(usageDay(new Date("2026-10-21T23:30:00-02:00"))).toBe("2026-10-22");
  });
});
