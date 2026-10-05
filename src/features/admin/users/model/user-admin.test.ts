import { describe, expect, it } from "vitest";

import {
  banExpiresFor,
  displayName,
  hasPremiumAccess,
  isBanActive,
  parseUserFilter,
  premiumGrantOf,
  premiumStatus,
  premiumUntilFor,
  protectionFor,
  signupMethods,
  userFilterWhere,
  userSearchWhere,
} from "./user-admin";

import { SiteConfig } from "@/shared/config/site-config";

const now = new Date("2026-09-28T10:00:00Z");

describe("premium access", () => {
  it("gives calendar months, a year, or no end for life", () => {
    expect(premiumUntilFor("1m", now)?.toISOString()).toBe("2026-10-28T10:00:00.000Z");
    expect(premiumUntilFor("3m", now)?.toISOString()).toBe("2026-12-28T10:00:00.000Z");
    expect(premiumUntilFor("1y", now)?.toISOString()).toBe("2027-09-28T10:00:00.000Z");
    expect(premiumUntilFor("lifetime", now)).toBeNull();
  });

  it("reads lifetime, dated, expired and no access", () => {
    expect(premiumStatus({ isPremium: true, premiumUntil: null }, now)).toEqual({ kind: "lifetime" });
    expect(premiumStatus({ isPremium: true, premiumUntil: new Date("2026-10-01") }, now).kind).toBe("until");
    expect(premiumStatus({ isPremium: true, premiumUntil: new Date("2026-09-01") }, now).kind).toBe("expired");
    expect(premiumStatus({ isPremium: false, premiumUntil: new Date("2027-01-01") }, now)).toEqual({ kind: "none" });
    expect(premiumStatus({ isPremium: null, premiumUntil: null }, now)).toEqual({ kind: "none" });
  });

  it("only counts an access that is still running", () => {
    expect(hasPremiumAccess({ isPremium: true, premiumUntil: null }, now)).toBe(true);
    expect(hasPremiumAccess({ isPremium: true, premiumUntil: new Date("2026-09-28T10:00:01Z") }, now)).toBe(true);
    expect(hasPremiumAccess({ isPremium: true, premiumUntil: now }, now)).toBe(false);
    expect(hasPremiumAccess({ isPremium: false, premiumUntil: null }, now)).toBe(false);
  });
});

describe("bans", () => {
  it("ends after the chosen length, or never", () => {
    expect(banExpiresFor("1d", now)?.toISOString()).toBe("2026-09-29T10:00:00.000Z");
    expect(banExpiresFor("7d", now)?.toISOString()).toBe("2026-10-05T10:00:00.000Z");
    expect(banExpiresFor("30d", now)?.toISOString()).toBe("2026-10-28T10:00:00.000Z");
    expect(banExpiresFor("permanent", now)).toBeNull();
  });

  it("no longer counts once its end date has passed", () => {
    expect(isBanActive({ banned: true, banExpires: null }, now)).toBe(true);
    expect(isBanActive({ banned: true, banExpires: new Date("2026-09-29") }, now)).toBe(true);
    expect(isBanActive({ banned: true, banExpires: new Date("2026-09-27") }, now)).toBe(false);
    expect(isBanActive({ banned: false, banExpires: null }, now)).toBe(false);
    expect(isBanActive({ banned: null, banExpires: null }, now)).toBe(false);
  });
});

describe("list filters and search", () => {
  it("falls back to every user for an unknown filter", () => {
    expect(parseUserFilter("coaches")).toBe("coaches");
    expect(parseUserFilter("nope")).toBe("all");
    expect(parseUserFilter(undefined)).toBe("all");
    expect(userFilterWhere("all", now)).toEqual({});
  });

  it("filters coaches on the onboarding JSON and premium/banned on running periods", () => {
    expect(userFilterWhere("coaches", now)).toEqual({ onboardingPreferences: { path: ["accountType"], equals: "coach" } });
    expect(userFilterWhere("premium", now)).toEqual({ isPremium: true, OR: [{ premiumUntil: null }, { premiumUntil: { gt: now } }] });
    expect(userFilterWhere("banned", now)).toEqual({ banned: true, OR: [{ banExpires: null }, { banExpires: { gt: now } }] });
    expect(userFilterWhere("new", now)).toEqual({ createdAt: { gte: new Date("2026-09-21T10:00:00Z") } });
  });

  it("matches every word of the search on the name or the e-mail", () => {
    expect(userSearchWhere("   ")).toEqual({});
    const where = userSearchWhere("jean gmail");
    expect(where.AND).toHaveLength(2);
    expect(JSON.stringify(where)).toContain("\"contains\":\"jean\"");
    expect(JSON.stringify(where)).toContain("\"contains\":\"gmail\"");
  });
});

describe("protected accounts", () => {
  const admin = { id: "a1" };

  it("stops an admin from demoting, banning or deleting themselves", () => {
    const self = { id: "a1", email: "me@example.com" };
    expect(protectionFor(admin, self, "role")).toBe("SELF");
    expect(protectionFor(admin, self, "ban")).toBe("SELF");
    expect(protectionFor(admin, self, "delete")).toBe("SELF");
    // Giving yourself premium or changing your account type locks nobody out
    expect(protectionFor(admin, self, "premium")).toBeNull();
    expect(protectionFor(admin, self, "account_type")).toBeNull();
  });

  it("protects the owner's account whatever the case of the address", () => {
    const owner = { id: "o1", email: SiteConfig.email.admin.toUpperCase() };
    expect(protectionFor(admin, owner, "role")).toBe("OWNER");
    expect(protectionFor(admin, owner, "delete")).toBe("OWNER");
    expect(protectionFor(admin, owner, "premium")).toBeNull();
  });

  it("lets an admin manage any other account", () => {
    expect(protectionFor(admin, { id: "u2", email: "someone@example.com" }, "ban")).toBeNull();
  });
});

describe("display helpers", () => {
  it("labels the sign-up methods once each", () => {
    expect(signupMethods(["credential", "google", "credential"])).toEqual(["E-mail", "Google"]);
  });

  it("prefers the first and last name, then the name, then the e-mail", () => {
    expect(displayName({ name: "x", firstName: "Jean", lastName: "Dupont", email: "j@d.fr" })).toBe("Jean Dupont");
    expect(displayName({ name: "Jeannot", firstName: "", lastName: "", email: "j@d.fr" })).toBe("Jeannot");
    expect(displayName({ name: " ", firstName: "", lastName: "", email: "j@d.fr" })).toBe("j@d.fr");
  });
});

describe("premiumGrantOf", () => {
  it("selects the button of the access in force", () => {
    expect(premiumGrantOf({ kind: "lifetime" }, now)).toBe("lifetime");
    // Given today for a month: "1 mois", not "À vie"
    const month = premiumUntilFor("1m", now) as Date;
    expect(premiumGrantOf({ kind: "until", until: month }, now)).toBe("1m");
    expect(premiumGrantOf({ kind: "until", until: premiumUntilFor("1y", now) as Date }, now)).toBe("1y");
  });

  it("selects none for a precise date, an access given another day, an ended one or none", () => {
    expect(premiumGrantOf({ kind: "until", until: new Date("2026-11-15T12:00:00Z") }, now)).toBeNull();
    const later = new Date("2026-10-10T10:00:00Z");
    expect(premiumGrantOf({ kind: "until", until: premiumUntilFor("1m", now) as Date }, later)).toBeNull();
    expect(premiumGrantOf({ kind: "expired", until: new Date("2026-09-01T00:00:00Z") }, now)).toBeNull();
    expect(premiumGrantOf({ kind: "none" }, now)).toBeNull();
  });
});
