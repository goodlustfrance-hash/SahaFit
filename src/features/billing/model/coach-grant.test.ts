import { describe, expect, it } from "vitest";

import { coachGrantKey, coachGrantOf } from "./coach-grant";

const now = new Date("2026-10-02T12:00:00Z");
const row = (features: unknown, extra: { key?: string; validFrom?: Date; validUntil?: Date | null } = {}) => ({
  key: coachGrantKey("u1"),
  features,
  validFrom: new Date("2026-10-01T00:00:00Z"),
  validUntil: null,
  ...extra,
});

describe("coach plan offered by an administrator", () => {
  it("reads the plan of the account's grant, for life without an end", () => {
    expect(coachGrantKey("u1")).toBe("coach-grant:u1");
    expect(coachGrantOf([row({ coachPlan: "coach_elite" })], now)).toBe("coach_elite");
    expect(coachGrantOf([], now)).toBeNull();
  });

  it("ignores other licences, unknown or athlete plans, and grants not in force", () => {
    expect(coachGrantOf([row({ coachPlan: "coach_pro" }, { key: "SAHA-1234" })], now)).toBeNull();
    expect(coachGrantOf([row({ coachPlan: "premium_yearly" }), row({ coachPlan: "gold" }), row(null), row(["coach_pro"])], now)).toBeNull();
    expect(coachGrantOf([row({ coachPlan: "coach_pro" }, { validUntil: new Date("2026-10-02T11:59:59Z") })], now)).toBeNull();
    expect(coachGrantOf([row({ coachPlan: "coach_pro" }, { validFrom: new Date("2026-10-03T00:00:00Z") })], now)).toBeNull();
  });

  it("keeps the most generous plan when there are several", () => {
    expect(
      coachGrantOf([row({ coachPlan: "coach_starter" }), row({ coachPlan: "coach_elite" }), row({ coachPlan: "coach_pro" })], now),
    ).toBe("coach_elite");
  });
});
