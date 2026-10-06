import { describe, expect, it } from "vitest";

import { aiPlanOf, allowanceStart, usageMonth } from "./ai-plan";

import { resolveAccess } from "@/features/billing/model/access";

const now = new Date("2026-10-05T12:00:00Z");
const base = { role: "user", isPremium: false, premiumUntil: null, subscriptions: [], coachGrant: null, now };
const sub = (plan: string, status: string) => ({ plan, status, currentPeriodEnd: null, cancelAtPeriodEnd: false, trialEnd: null });
const planOf = (input: Partial<Parameters<typeof resolveAccess>[0]>) => aiPlanOf(resolveAccess({ ...base, ...input }));

describe("aiPlanOf (through resolveAccess, as the server reads it)", () => {
  it("free, admin and paying members", () => {
    expect(planOf({})).toBe("free");
    expect(planOf({ role: "admin" })).toBe("unlimited");
    expect(planOf({ subscriptions: [sub("premium_monthly", "active")] })).toBe("premium");
    expect(planOf({ subscriptions: [sub("premium_monthly", "past_due")] })).toBe("premium");
    expect(planOf({ isPremium: true })).toBe("premium");
    expect(planOf({ coachGrant: "coach_starter" })).toBe("premium");
  });

  it("the free trial alone gets the trial allowance", () => {
    expect(planOf({ subscriptions: [sub("premium_monthly", "trialing")] })).toBe("trial");
    expect(planOf({ subscriptions: [{ ...sub("coach_pro", "trialing"), provider: "store" as const }] })).toBe("trial");
  });

  it("a trial whose first payment failed keeps the trial allowance; a later failure keeps Premium", () => {
    const trialEnd = new Date("2026-09-28T12:00:00Z");
    const unpaid = { ...sub("premium_monthly", "past_due"), trialEnd, currentPeriodEnd: new Date("2026-10-28T12:00:00Z") };
    expect(planOf({ subscriptions: [unpaid] })).toBe("trial");
    // Two months paid after the trial, then the card fails
    const paidBefore = { ...sub("premium_monthly", "past_due"), trialEnd: new Date("2026-07-28T12:00:00Z"), currentPeriodEnd: new Date("2026-10-28T12:00:00Z") };
    expect(planOf({ subscriptions: [paidBefore] })).toBe("premium");
    // A yearly plan: its first period after the trial is a year long
    expect(planOf({ subscriptions: [{ ...sub("premium_yearly", "past_due"), trialEnd, currentPeriodEnd: new Date("2027-09-28T12:00:00Z") }] })).toBe(
      "trial",
    );
  });

  it("a trial beside something that already gives Premium keeps the Premium allowance", () => {
    // Premium or a coach plan given by the admin, then a trial started on top of it
    expect(planOf({ isPremium: true, subscriptions: [sub("coach_starter", "trialing")] })).toBe("premium");
    expect(planOf({ isPremium: true, premiumUntil: new Date("2026-12-31"), subscriptions: [sub("premium_monthly", "trialing")] })).toBe("premium");
    expect(planOf({ coachGrant: "coach_elite", subscriptions: [sub("premium_monthly", "trialing")] })).toBe("premium");
    // A paid Premium, then a trial of a higher coach plan (which ranks first)
    expect(planOf({ subscriptions: [sub("premium_monthly", "active"), sub("coach_pro", "trialing")] })).toBe("premium");
    // An admin grant that has ended does not count
    expect(planOf({ isPremium: true, premiumUntil: new Date("2026-09-01"), subscriptions: [sub("premium_monthly", "trialing")] })).toBe("trial");
  });

  it("counts the trial over its last days, not from the 1st", () => {
    expect(allowanceStart("premium", new Date("2026-11-03T08:00:00Z")).toISOString()).toBe("2026-11-01T00:00:00.000Z");
    // A trial from 28 October to 4 November: its October use still counts on 3 November
    expect(allowanceStart("trial", new Date("2026-11-03T08:00:00Z")).getTime()).toBeLessThanOrEqual(Date.parse("2026-10-28T00:00:00Z"));
    expect(allowanceStart("trial", new Date("2026-11-03T08:00:00Z")).toISOString()).toBe("2026-09-19T00:00:00.000Z");
    // A trial ending on 9 November started on the 2nd at the earliest: Premium used before it (an ended grant) is not counted
    expect(allowanceStart("trial", new Date("2026-11-03T08:00:00Z"), new Date("2026-11-09T12:00:00Z")).toISOString()).toBe("2026-11-02T00:00:00.000Z");
  });

  it("starts the month on the 1st, UTC", () => {
    expect(usageMonth(new Date("2026-10-05T18:00:00Z")).toISOString()).toBe("2026-10-01T00:00:00.000Z");
  });
});
