import { describe, expect, it } from "vitest";

import { DISCIPLINES, emptyFitnessProfile, fitnessProfileSchema, isFitnessProfileComplete, parseFitnessProfile } from "./fitness-profile.schema";

import { GENERATOR_DISCIPLINES } from "@/features/program-generator/model/build-program-plan";

describe("parseFitnessProfile", () => {
  it("returns the empty profile when nothing is stored", () => {
    expect(parseFitnessProfile(null)).toEqual(emptyFitnessProfile);
    expect(parseFitnessProfile("oops")).toEqual(emptyFitnessProfile);
  });

  it("reads preferences saved by the mobile app (goals array, no body data)", () => {
    const profile = parseFitnessProfile({ goals: ["build_muscle"], fitnessLevel: "intermediate", equipment: ["DUMBBELL"], muscles: [], duration: 60, weeklyFrequency: 4 });
    expect(profile.goal).toBe("build_muscle");
    expect(profile.fitnessLevel).toBe("intermediate");
    expect(profile.weeklyFrequency).toBe(4);
    expect(profile.duration).toBe(60);
    expect(profile.disciplines).toEqual([]);
  });

  it("keeps valid fields when one stored value is invalid", () => {
    const profile = parseFitnessProfile({ fitnessLevel: "advanced", goal: "fly_to_the_moon", disciplines: ["boxing", "mma"], weightKg: 9999 });
    expect(profile.fitnessLevel).toBe("advanced");
    expect(profile.goal).toBeNull();
    expect(profile.weightKg).toBeNull();
    expect(profile.disciplines).toEqual(["boxing", "mma"]);
  });

  it("keeps the known disciplines when the list holds one this version does not know", () => {
    // A newer mobile app may send a discipline the web does not offer yet: the others are kept
    expect(parseFitnessProfile({ disciplines: ["pilates", "yoga", "boxing", "boxing", 3] }).disciplines).toEqual(["pilates", "boxing"]);
    expect(parseFitnessProfile({ disciplines: "pilates" }).disciplines).toEqual([]);
  });
});

describe("disciplines", () => {
  it("are the ones a program can be generated for", () => {
    expect([...DISCIPLINES]).toEqual([...GENERATOR_DISCIPLINES]);
  });
});

describe("fitnessProfileSchema", () => {
  it("rejects impossible body values", () => {
    expect(fitnessProfileSchema.safeParse({ ...emptyFitnessProfile, heightCm: 20 }).success).toBe(false);
    expect(fitnessProfileSchema.safeParse({ ...emptyFitnessProfile, birthYear: new Date().getFullYear() }).success).toBe(false);
    expect(fitnessProfileSchema.safeParse({ ...emptyFitnessProfile, weeklyFrequency: 9 }).success).toBe(false);
  });

  it("accepts a complete profile", () => {
    const complete = { ...emptyFitnessProfile, sex: "female" as const, birthYear: 1994, heightCm: 168, weightKg: 61.5, fitnessLevel: "beginner" as const, goal: "stay_fit" as const, disciplines: ["muay_thai" as const], healthDataConsent: true };
    expect(fitnessProfileSchema.safeParse(complete).success).toBe(true);
    expect(isFitnessProfileComplete(complete)).toBe(true);
    expect(isFitnessProfileComplete(emptyFitnessProfile)).toBe(false);
  });
});
