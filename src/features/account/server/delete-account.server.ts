import { prisma } from "@/shared/lib/prisma";
import { cancelStripeSubscriptions } from "@/features/billing/server/billing.server";

/**
 * Deletes a member and everything linked to their account (the member themself from their profile, or an
 * administrator). Their Stripe subscriptions are cancelled first: when one is billed and Stripe cannot be reached,
 * this throws and nothing is deleted. A subscription bought in the store app is managed by the store: the member is
 * told to cancel it there (it cannot be cancelled from here).
 */
export async function deleteAccount(userId: string): Promise<void> {
  await cancelStripeSubscriptions(userId);
  // Workout sessions and the legacy subscriptions block the deletion (no cascade in the database); the rest follows the
  // user (sessions, runs, programs they own, enrolments, favourites, invitations they sent, store data, push devices)
  await prisma.$transaction([
    prisma.workoutSession.deleteMany({ where: { userId } }),
    prisma.subscription.deleteMany({ where: { userId } }),
    prisma.user.delete({ where: { id: userId } }),
  ]);
}
