import Stripe from "stripe";

import { prisma } from "@/shared/lib/prisma";
import { BillingError, cancelStripeSubscriptions } from "@/features/billing/server/billing.server";
import { revokeAppleTokens } from "@/features/auth/server/apple-tokens.server";

/** A subscription still billed could not be cancelled on Stripe (or Stripe is not configured): nothing was deleted. */
export class StripeCancellationError extends Error {
  constructor(cause: unknown) {
    super("stripe_cancellation_failed", { cause });
  }
}

/**
 * Deletes a member and everything linked to their account (the member themself from their profile, or an
 * administrator). Their Stripe subscriptions are cancelled first: when one is billed and Stripe cannot be reached,
 * this throws a StripeCancellationError and nothing is deleted (any other failure is thrown as it is). A subscription
 * bought in the store app is managed by the store: the member is told to cancel it there (it cannot be cancelled from
 * here). The Apple tokens of a member who signed in with Apple are revoked, as Apple asks (never blocks the deletion).
 */
export async function deleteAccount(userId: string): Promise<void> {
  try {
    await cancelStripeSubscriptions(userId);
  } catch (error) {
    // The billed subscriptions are first read from the database: a failure there is not Stripe's and goes through as it is
    if (error instanceof BillingError || error instanceof Stripe.errors.StripeError) throw new StripeCancellationError(error);
    throw error;
  }
  await revokeAppleTokens(userId);
  await prisma.$transaction([
    // The programs the user owns follow the user, but not what other members did with them (no cascade in the
    // database): their enrollments, whose progress rows cascade, and any progress on these sessions filed under
    // another enrollment (nothing checks that a progress row's session belongs to its enrollment's program)
    prisma.userSessionProgress.deleteMany({ where: { session: { week: { program: { ownerId: userId } } } } }),
    prisma.userProgramEnrollment.deleteMany({ where: { program: { ownerId: userId } } }),
    // Workout sessions and the legacy subscriptions block the deletion too
    prisma.workoutSession.deleteMany({ where: { userId } }),
    // The exercises a coach created: out of their programs (only theirs can use them), then gone, except those in other
    // members' workout history, which keep their name only (no more owner, video, photo or instructions)
    prisma.programSessionExercise.deleteMany({ where: { exercise: { ownerId: userId } } }),
    prisma.exercise.deleteMany({ where: { ownerId: userId, WorkoutSessionExercise: { none: {} } } }),
    prisma.exercise.updateMany({
      where: { ownerId: userId },
      data: { ownerId: null, fullVideoUrl: null, fullVideoImageUrl: null, description: null, introduction: null },
    }),
    prisma.subscription.deleteMany({ where: { userId } }),
    // Feedback would only be unlinked, keeping the message and the e-mail address; licences too (the coach plan an
    // administrator offered, billing/model/coach-grant.ts)
    prisma.feedbacks.deleteMany({ where: { userId } }),
    prisma.license.deleteMany({ where: { userId } }),
    // The rest follows the user (sessions, runs, programs they own, enrolments, favourites, invitations they sent, AI
    // coach data, store data, push devices); alerts they handled are only unlinked
    prisma.user.delete({ where: { id: userId } }),
  ]);
}
