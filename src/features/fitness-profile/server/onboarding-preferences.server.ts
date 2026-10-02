import { Prisma } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { scrubRunWeights } from "@/features/running/server/run-weight-privacy";

/**
 * Stores the onboardingPreferences of a user (the training profile) under the health-data consent rules. Shared by the
 * web form (saveFitnessProfileAction) and the mobile API (PUT /api/user/preferences), so both apply the same rules:
 * - with the consent, sex, birth year, height and weight are stored as given;
 * - without it (withdrawn or never given), they are not stored at all, and the weight copied into the user's runs goes
 *   too, in the same transaction (column and JSON copies; the calories already estimated are kept). Each device scrubs
 *   its own copies.
 * `preferences` is the whole new value (already merged with the stored one). Resolves with what was stored.
 */
export async function saveOnboardingPreferences(userId: string, preferences: Record<string, unknown>): Promise<Record<string, unknown>> {
  const consent = preferences.healthDataConsent === true;
  const next = consent ? preferences : { ...preferences, sex: null, birthYear: null, heightCm: null, weightKg: null };

  const update = prisma.user.update({ where: { id: userId }, data: { onboardingPreferences: next as Prisma.InputJsonValue } });
  if (consent) {
    await update;
  } else {
    await prisma.$transaction([update, scrubRunWeights(prisma, userId)]);
  }
  return next;
}
