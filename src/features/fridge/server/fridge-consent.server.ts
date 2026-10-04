import { prisma } from "@/shared/lib/prisma";

/**
 * The member's agreement that the Chef IA sends their photos, ingredients and choices to the AI provider (Anthropic),
 * given once on the consent card (ui/fridge-consent-card.tsx) and kept on their fridge_usage row. The API sends
 * nothing without it (App Store rule 5.1.2(i)).
 */

export async function hasFridgeConsent(userId: string): Promise<boolean> {
  const row = await prisma.fridgeUsage.findUnique({ where: { userId }, select: { consentAt: true } });
  return Boolean(row?.consentAt);
}

export async function recordFridgeConsent(userId: string, now: Date = new Date()): Promise<void> {
  await prisma.fridgeUsage.upsert({ where: { userId }, create: { userId, consentAt: now }, update: { consentAt: now } });
}
