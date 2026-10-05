import { describe, expect, it } from "vitest";

import { canAddStudent, FREE_ACCESS, resolveAccess } from "./access";

import type { SubscriptionState } from "./access";

const now = new Date("2026-10-01T12:00:00Z");
const sub = (plan: string, status: string, extra: Partial<SubscriptionState> = {}): SubscriptionState => ({
  plan,
  status,
  currentPeriodEnd: new Date("2026-11-01T00:00:00Z"),
  cancelAtPeriodEnd: false,
  trialEnd: null,
  ...extra,
});
const base = { role: "user", isPremium: false, premiumUntil: null, subscriptions: [] as SubscriptionState[], now };

describe("resolveAccess", () => {
  it("gives nothing to a member without a plan", () => {
    expect(resolveAccess(base)).toEqual(FREE_ACCESS);
  });

  it("unlocks Premium while a Stripe subscription is trialing, active or past due, not after", () => {
    for (const status of ["trialing", "active", "past_due"]) {
      expect(resolveAccess({ ...base, subscriptions: [sub("premium_monthly", status)] })).toMatchObject({ tier: "premium", premium: true, source: "stripe" });
    }
    for (const status of ["canceled", "unpaid", "incomplete", "incomplete_expired", "paused"]) {
      expect(resolveAccess({ ...base, subscriptions: [sub("premium_yearly", status)] }).premium).toBe(false);
    }
  });

  it("counts a subscription bought in the store app the same way, and says where it is managed", () => {
    expect(resolveAccess({ ...base, subscriptions: [sub("premium_monthly", "trialing", { provider: "store" })] })).toMatchObject({
      tier: "premium",
      source: "store",
      subscription: { plan: "premium_monthly", provider: "store" },
    });
    expect(resolveAccess({ ...base, subscriptions: [sub("premium_monthly", "canceled", { provider: "store" })] }).premium).toBe(false);
    // The best plan wins, whoever sells it
    const both = [sub("premium_yearly", "active", { provider: "stripe" }), sub("coach_pro", "active", { provider: "store" })];
    expect(resolveAccess({ ...base, subscriptions: both })).toMatchObject({ tier: "coach_pro", source: "store" });
  });

  it("includes Premium in every coach plan, with the students of the plan", () => {
    expect(resolveAccess({ ...base, subscriptions: [sub("coach_starter", "active")] })).toMatchObject({
      tier: "coach_starter",
      premium: true,
      coachPlan: "coach_starter",
      maxStudents: 5,
    });
    expect(resolveAccess({ ...base, subscriptions: [sub("coach_pro", "trialing")] }).maxStudents).toBe(30);
    expect(resolveAccess({ ...base, subscriptions: [sub("coach_elite", "active")] }).maxStudents).toBeNull();
  });

  it("keeps the most generous subscription in force and ignores unknown plans", () => {
    const access = resolveAccess({
      ...base,
      subscriptions: [sub("premium_monthly", "active"), sub("coach_pro", "past_due"), sub("coach_elite", "canceled"), sub("gold", "active")],
    });
    expect(access.tier).toBe("coach_pro");
    expect(access.subscription?.plan).toBe("coach_pro");
  });

  it("honours the premium given by an administrator until its end date, for life without one", () => {
    expect(resolveAccess({ ...base, isPremium: true })).toMatchObject({ premium: true, source: "grant", coachPlan: null });
    expect(resolveAccess({ ...base, isPremium: true, premiumUntil: new Date("2026-12-01") }).premium).toBe(true);
    expect(resolveAccess({ ...base, isPremium: true, premiumUntil: new Date("2026-09-01") }).premium).toBe(false);
    // A paid plan wins over the grant (its coach features)
    expect(resolveAccess({ ...base, isPremium: true, subscriptions: [sub("coach_pro", "active")] }).source).toBe("stripe");
  });

  it("gives an administrator everything", () => {
    expect(resolveAccess({ ...base, role: "admin" })).toMatchObject({ premium: true, source: "admin", coachPlan: "coach_elite", maxStudents: null });
  });

  it("counts a coach plan offered by an administrator like a subscription to it, Premium included", () => {
    expect(resolveAccess({ ...base, coachGrant: "coach_elite" })).toEqual({
      tier: "coach_elite",
      premium: true,
      source: "grant",
      coachPlan: "coach_elite",
      maxStudents: null,
      subscription: null,
      trialOnly: false,
    });
    // A subscription to a lesser plan keeps its management, the offered plan sets the seats
    expect(resolveAccess({ ...base, coachGrant: "coach_pro", subscriptions: [sub("premium_monthly", "active")] })).toMatchObject({
      tier: "coach_pro",
      source: "stripe",
      coachPlan: "coach_pro",
      maxStudents: 30,
      subscription: { plan: "premium_monthly" },
    });
    // A better plan bought keeps the lead
    expect(resolveAccess({ ...base, coachGrant: "coach_starter", subscriptions: [sub("coach_elite", "active")] })).toMatchObject({
      coachPlan: "coach_elite",
      maxStudents: null,
    });
  });
});

describe("canAddStudent", () => {
  it("counts the seats of the coach plan", () => {
    const starter = resolveAccess({ ...base, subscriptions: [sub("coach_starter", "active")] });
    expect(canAddStudent(starter, 4)).toBe(true);
    expect(canAddStudent(starter, 5)).toBe(false);
    const elite = resolveAccess({ ...base, subscriptions: [sub("coach_elite", "active")] });
    expect(canAddStudent(elite, 5_000)).toBe(true);
    expect(canAddStudent(resolveAccess({ ...base, subscriptions: [sub("premium_monthly", "active")] }), 0)).toBe(false);
    expect(canAddStudent(FREE_ACCESS, 0)).toBe(false);
  });
});
