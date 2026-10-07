import { prisma } from "@/shared/lib/prisma";

/**
 * The member's agreement that the Chef IA sends their photos, ingredients and choices to SahaFit's AI provider (one of
 * the keys of Admin → Fournisseurs IA), given on the consent card (ui/fridge-consent-card.tsx) and kept on their
 * fridge_usage row. The API sends nothing without it (App Store rule 5.1.2(i)).
 */

/**
 * The card speaks of "our AI provider" (any of the providers listed in the privacy policy) since this date: a member
 * who accepted the earlier card, which named one provider, accepts the new one once. Never later than the release, or
 * a new consent would not count.
 */
export const FRIDGE_PROVIDER_DISCLOSED_AT = new Date("2026-10-07T00:00:00Z");

export async function hasFridgeConsent(userId: string): Promise<boolean> {
  const row = await prisma.fridgeUsage.findUnique({ where: { userId }, select: { consentAt: true } });
  return Boolean(row?.consentAt && row.consentAt >= FRIDGE_PROVIDER_DISCLOSED_AT);
}

export async function recordFridgeConsent(userId: string, now: Date = new Date()): Promise<void> {
  await prisma.fridgeUsage.upsert({ where: { userId }, create: { userId, consentAt: now }, update: { consentAt: now } });
}
