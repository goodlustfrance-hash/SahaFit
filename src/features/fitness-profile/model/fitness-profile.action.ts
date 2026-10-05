"use server";

import { saveOnboardingPreferences } from "../server/onboarding-preferences.server";
import { fitnessProfileSchema, parseFitnessProfile } from "./fitness-profile.schema";

import { prisma } from "@/shared/lib/prisma";
import { authenticatedActionClient } from "@/shared/api/safe-actions";


export const getFitnessProfileAction = authenticatedActionClient.action(async ({ ctx }) => {
  const user = await prisma.user.findUnique({ where: { id: ctx.user.id }, select: { onboardingPreferences: true } });
  return parseFitnessProfile(user?.onboardingPreferences);
});

export const saveFitnessProfileAction = authenticatedActionClient.schema(fitnessProfileSchema).action(async ({ parsedInput, ctx }) => {
  const user = await prisma.user.findUnique({ where: { id: ctx.user.id }, select: { onboardingPreferences: true } });
  const existing = (user?.onboardingPreferences ?? {}) as Record<string, unknown>;

  // Without consent, personal body data is not stored at all (and the weight leaves the runs too)
  const next = await saveOnboardingPreferences(ctx.user.id, {
    // keys already used by the mobile app keep their defaults when missing
    equipment: [],
    muscles: [],
    ...existing,
    ...parsedInput,
    // Coach comes with a coach plan (billing sync) or from an administrator, never from this form
    accountType: parseFitnessProfile(existing).accountType,
    goals: parsedInput.goal ? [parsedInput.goal] : [],
  });
  return parseFitnessProfile(next);
});
