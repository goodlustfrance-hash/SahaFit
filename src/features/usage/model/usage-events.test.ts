import { describe, expect, it } from "vitest";

import { clientUsageLabel, isClientUsageEvent, normalizeUsageLabel, offersViewLabel, usageDay } from "./usage-events";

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

describe("clientUsageLabel", () => {
  it("keeps any source of a visit, normalised", () => {
    expect(clientUsageLabel("visit", "Instagram")).toBe("instagram");
    expect(clientUsageLabel("visit", "news.example.org")).toBe("news.example.org");
    expect(clientUsageLabel("visit", "Facebook Ads")).toBe("other");
    expect(clientUsageLabel("visit", undefined)).toBe("");
  });

  it("keeps only the kinds of workout without an account", () => {
    for (const event of ["guest_start", "guest_finish"] as const) {
      expect(clientUsageLabel(event, "builder")).toBe("builder");
      expect(clientUsageLabel(event, "Rounds")).toBe("rounds");
      expect(clientUsageLabel(event, "gps")).toBe("other");
      expect(clientUsageLabel(event, "")).toBe("other");
    }
  });

  it("keeps only the locks for a locked offer, and the locks or none for the offers page", () => {
    for (const feature of ["gps", "heart_live", "bag_levels", "programs", "fridge", "coach"]) {
      expect(clientUsageLabel("paywall", feature)).toBe(feature);
      expect(clientUsageLabel("offers", feature)).toBe(feature);
    }
    expect(clientUsageLabel("offers", "direct")).toBe("direct");
    expect(clientUsageLabel("paywall", "direct")).toBe("other");
    expect(clientUsageLabel("paywall", "buy-pills.example.com")).toBe("other");
    expect(clientUsageLabel("offers", "portal")).toBe("other");
    expect(clientUsageLabel("offers", 42)).toBe("other");
  });
});

describe("offersViewLabel", () => {
  it("counts the lock the offers page was opened from, else direct", () => {
    expect(offersViewLabel({ from: "gps" })).toBe("gps");
    expect(offersViewLabel({})).toBe("direct");
    expect(offersViewLabel({ from: "" })).toBe("direct");
    expect(offersViewLabel({ from: ["gps", "coach"] })).toBe("direct");
  });

  it("counts no view on a return from Stripe Checkout or from the billing portal", () => {
    expect(offersViewLabel({ checkout: "success" })).toBeNull();
    expect(offersViewLabel({ checkout: "cancel", from: "gps" })).toBeNull();
    expect(offersViewLabel({ checkout: "" })).toBeNull();
    expect(offersViewLabel({ from: "portal" })).toBeNull();
  });
});

describe("usageDay", () => {
  it("is the UTC date", () => {
    expect(usageDay(new Date("2026-10-21T23:30:00Z"))).toBe("2026-10-21");
    expect(usageDay(new Date("2026-10-21T23:30:00-02:00"))).toBe("2026-10-22");
  });
});
