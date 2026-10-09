import { describe, expect, it } from "vitest";

import { COACH_SYSTEM_PROMPT, languageName, renderMemberContext, type MemberSnapshot } from "./prompts";
import { AI_MODULE_IDS } from "./modules";

const member: MemberSnapshot = {
  firstName: "Karim",
  locale: "fr",
  today: "2026-09-28",
  accountType: "individual",
  premium: false,
  profile: { age: 29, sex: "male", heightCm: 178, weightKg: 82, bmi: 25.9, level: "intermediate", goal: "lose_weight", disciplines: ["boxing", "fitness"], weeklyFrequency: 3, sessionMinutes: 45 },
  activity: { workoutsLast30Days: 7, workoutsTotal: 40, lastWorkoutDate: "2026-09-26", averageRatingLast30Days: 4.2, runsLast30Days: 3, runKmLast30Days: 17.5, lastRun: { date: "2026-09-27", km: 6.2, pacePerKm: "5:40" } },
  programs: [{ title: "Boxe débutant", week: 2, session: 3, completedSessions: 5, coach: "Coach Sam" }],
  memory: { summary: "Prépare un gala amateur en mai.", injuries: [{ area: "genou droit", note: "douleur en descente", since: "lundi", status: "active" }], motivation: "ok" },
};

describe("AI coach prompts", () => {
  it("lists every module the coach can open", () => {
    for (const id of AI_MODULE_IDS) expect(COACH_SYSTEM_PROMPT).toContain(`- ${id}:`);
  });

  it("renders the member context with their data and nothing invented", () => {
    const text = renderMemberContext(member);
    expect(text).toContain("French");
    expect(text).toContain("Weight: 82 kg");
    expect(text).toContain("BMI: 25.9");
    expect(text).toContain("7 in the last 30 days");
    expect(text).toContain("6.2 km at 5:40/km");
    expect(text).toContain("Boxe débutant: week 2, session 3, 5 sessions done (coach: Coach Sam)");
    expect(text).toContain("genou droit (active, since lundi: douleur en descente)");
    expect(text).toContain("Prépare un gala amateur en mai.");
  });

  it("shows dashes for missing data and is stable for the same input", () => {
    const empty: MemberSnapshot = {
      ...member,
      profile: { age: null, sex: null, heightCm: null, weightKg: null, bmi: null, level: null, goal: null, disciplines: [], weeklyFrequency: null, sessionMinutes: null },
      activity: { workoutsLast30Days: 0, workoutsTotal: 0, lastWorkoutDate: null, averageRatingLast30Days: null, runsLast30Days: 0, runKmLast30Days: 0, lastRun: null },
      programs: [],
      memory: { summary: null, injuries: [], motivation: null },
    };
    const text = renderMemberContext(empty);
    expect(text).toContain("Weight: —");
    expect(text).toContain("Injuries / pains: none reported");
    expect(text).toContain("None");
    expect(renderMemberContext(empty)).toBe(text);
  });

  it("names no coach for a program whose owner gets no alerts, and the coach names no one else", () => {
    const text = renderMemberContext({ ...member, programs: [{ ...member.programs[0], coach: null }] });
    expect(text).toContain("Boxe débutant: week 2, session 3, 5 sessions done");
    expect(text).not.toContain("coach:");
    expect(COACH_SYSTEM_PROMPT).toContain("Call someone their coach only when the member context names them");
  });

  it("never talks about prices or buying on the website, and sends plans to My subscription and credits to the profile", () => {
    // The store apps sell through the App Store and Google Play only: the coach must not point anywhere else
    expect(COACH_SYSTEM_PROMPT).toContain("Never mention prices, payment methods, Stripe, discounts");
    expect(COACH_SYSTEM_PROMPT).toContain("never suggest buying anything on the website");
    expect(COACH_SYSTEM_PROMPT).toContain("point the member to \"My subscription\" in SahaFit");
    expect(COACH_SYSTEM_PROMPT).toContain("« Mon abonnement » (fr)");
    // The credit packs are on the profile page (AiUsageCard), not on the subscription screen
    expect(COACH_SYSTEM_PROMPT).toContain("\"My AI credits\" card of their profile");
    expect(COACH_SYSTEM_PROMPT).toContain("« Mes crédits IA » (fr)");
    // The avatar menu is on the left in Arabic (dir="rtl"): no side is given
    expect(COACH_SYSTEM_PROMPT).not.toMatch(/top (right|left)/);
  });

  it("falls back to French for an unknown language", () => {
    expect(languageName("de")).toBe(languageName("fr"));
  });
});
