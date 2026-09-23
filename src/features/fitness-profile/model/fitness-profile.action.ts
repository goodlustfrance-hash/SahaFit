"use server";

import { Prisma } from "@prisma/client";

import { fitnessProfileSchema, parseFitnessProfile } from "./fitness-profile.schema";

import { prisma } from "@/shared/lib/prisma";
import { authenticatedActionClient } from "@/shared/api/safe-actions";
import { scrubRunWeights } from "@/features/running/server/run-weight-privacy";


export const getFitnessProfileAction = authenticatedActionClient.action(async ({ ctx }) => {
  const user = await prisma.user.findUnique({ where: { id: ctx.user.id }, select: { onboardingPreferences: true } });
  return parseFitnessProfile(user?.onboardingPreferences);
});

export const saveFitnessProfileAction = authenticatedActionClient.schema(fitnessProfileSchema).action(async ({ parsedInput, ctx }) => {
  const user = await prisma.user.findUnique({ where: { id: ctx.user.id }, select: { onboardingPreferences: true } });
  const existing = (user?.onboardingPreferences ?? {}) as Record<string, unknown>;

  // Without consent, personal body data is not stored at all
  const bodyData = parsedInput.healthDataConsent
    ? { sex: parsedInput.sex, birthYear: parsedInput.birthYear, heightCm: parsedInput.heightCm, weightKg: parsedInput.weightKg }
    : { sex: null, birthYear: null, heightCm: null, weightKg: null };

  const next = {
    // keys already used by the mobile app keep their defaults when missing
    equipment: [],
    muscles: [],
    ...existing,
    ...parsedInput,
    ...bodyData,
    goals: parsedInput.goal ? [parsedInput.goal] : [],
  };

  const update = prisma.user.update({ where: { id: ctx.user.id }, data: { onboardingPreferences: next as Prisma.InputJsonValue } });
  if (parsedInput.healthDataConsent) {
    await update;
  } else {
    // Consent withdrawn (or never given): the weight copied into the user's runs goes too, in the same transaction
    // (column and JSON copies; the calories already estimated are kept). Each device scrubs its own copies.
    await prisma.$transaction([update, scrubRunWeights(prisma, ctx.user.id)]);
  }
  return parseFitnessProfile(next);
});
