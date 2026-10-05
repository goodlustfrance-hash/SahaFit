import { Prisma } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";

/**
 * The member's AI credit balance (user.aiCredits). Spending is one conditional UPDATE, so two requests at the same time
 * cannot both take the last credits; a purchase is credited once, keyed by its payment's id.
 */

export async function creditBalance(userId: string): Promise<number> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { aiCredits: true } });
  return user?.aiCredits ?? 0;
}

/** Takes `amount` credits; false (nothing taken) when the balance is too low. */
export async function spendCredits(userId: string, amount: number): Promise<boolean> {
  const { count } = await prisma.user.updateMany({
    where: { id: userId, aiCredits: { gte: amount } },
    data: { aiCredits: { decrement: amount } },
  });
  return count === 1;
}

/** Gives back credits taken for a call that failed (the member got nothing for them). */
export async function refundCredits(userId: string, amount: number): Promise<void> {
  await prisma.user.updateMany({ where: { id: userId }, data: { aiCredits: { increment: amount } } });
}

export interface CreditGrant {
  userId: string;
  source: "stripe" | "play_store" | "app_store" | "admin";
  /** The payment's own id (Stripe checkout session, store transaction): the same purchase is never credited twice. */
  externalId: string;
  pack: string;
  credits: number;
  amountCents?: number | null;
  currency?: string | null;
}

/** Credits a purchase: "granted", or "duplicate" when that payment was already credited (webhooks are retried). */
export async function grantCredits(grant: CreditGrant): Promise<"granted" | "duplicate"> {
  try {
    await prisma.$transaction([
      prisma.aiCreditPurchase.create({
        data: {
          userId: grant.userId,
          source: grant.source,
          externalId: grant.externalId,
          pack: grant.pack,
          credits: grant.credits,
          amountCents: grant.amountCents ?? null,
          currency: grant.currency ?? null,
        },
      }),
      prisma.user.update({ where: { id: grant.userId }, data: { aiCredits: { increment: grant.credits } } }),
    ]);
    return "granted";
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return "duplicate";
    throw error;
  }
}
