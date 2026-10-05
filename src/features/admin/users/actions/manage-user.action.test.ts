import { beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  cancelStripeSubscriptions: vi.fn(),
  transaction: vi.fn(),
  findUnique: vi.fn(),
  licenseUpsert: vi.fn(),
  licenseDeleteMany: vi.fn(),
}));

// The action client hands back the handler itself (the admin check is skipped): the test calls it with an admin context
vi.mock("@/shared/api/safe-actions", () => {
  const client = { use: () => client, schema: () => client, action: (handler: unknown) => handler };
  return { ActionError: class ActionError extends Error {}, authenticatedActionClient: client };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// Apple is never called by these tests (no Apple account); the real module would read the server environment
vi.mock("@/features/auth/server/apple-tokens.server", () => ({ revokeAppleTokens: vi.fn(async () => 0) }));
vi.mock("@/features/billing/server/billing.server", () => ({
  BillingError: class BillingError extends Error {},
  cancelStripeSubscriptions: mocks.cancelStripeSubscriptions,
}));
vi.mock("@/shared/lib/prisma", () => {
  const deleteMany = () => ({ deleteMany: vi.fn() });
  return {
    prisma: {
      $transaction: mocks.transaction,
      userSessionProgress: deleteMany(),
      userProgramEnrollment: deleteMany(),
      workoutSession: deleteMany(),
      programSessionExercise: deleteMany(),
      exercise: { deleteMany: vi.fn(), updateMany: vi.fn() },
      subscription: deleteMany(),
      feedbacks: deleteMany(),
      license: { deleteMany: mocks.licenseDeleteMany, upsert: mocks.licenseUpsert },
      user: { delete: vi.fn(), findUnique: mocks.findUnique },
    },
  };
});

import { deleteUserAction, setCoachGrantAction } from "./manage-user.action";

const run = deleteUserAction as unknown as (args: {
  parsedInput: { userId: string; confirmEmail: string };
  ctx: { user: { id: string; role: string } };
}) => Promise<{ ok: true }>;

const deleteMember = () =>
  run({ parsedInput: { userId: "u2", confirmEmail: "coach@example.com" }, ctx: { user: { id: "admin1", role: "admin" } } });

// How cancelStripeSubscriptions fails: Stripe cannot cancel, or the database read of the billed subscriptions before it
const stripeDown = new Stripe.errors.StripeConnectionError({ message: "An error occurred with our connection to Stripe." });
const databaseDown = new Prisma.PrismaClientKnownRequestError("Timed out fetching a new connection from the connection pool.", {
  code: "P2024",
  clientVersion: "test",
});

describe("deleteUserAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.findUnique.mockResolvedValue({ id: "u2", email: "coach@example.com", onboardingPreferences: null });
    mocks.cancelStripeSubscriptions.mockResolvedValue(0);
    mocks.transaction.mockResolvedValue([]);
  });

  it("deletes the account", async () => {
    await expect(deleteMember()).resolves.toEqual({ ok: true });
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
  });

  it("blames Stripe only when it could not cancel the subscription", async () => {
    mocks.cancelStripeSubscriptions.mockRejectedValue(stripeDown);
    await expect(deleteMember()).rejects.toThrow("Stripe n'a pas pu résilier l'abonnement de ce compte : rien n'a été supprimé. Réessaie.");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("gives a generic message for any other failure", async () => {
    mocks.transaction.mockRejectedValue(
      new Error("Foreign key constraint violated on the constraint: `user_session_progress_sessionId_fkey`"),
    );
    const failure = await deleteMember().catch((error: Error) => error);
    expect((failure as Error).message).toBe("La suppression de ce compte a échoué. Réessaie.");
  });

  it("does not blame Stripe when the subscriptions cannot be read: the database is not Stripe", async () => {
    mocks.cancelStripeSubscriptions.mockRejectedValue(databaseDown);
    const failure = await deleteMember().catch((error: Error) => error);
    expect((failure as Error).message).toBe("La suppression de ce compte a échoué. Réessaie.");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});

describe("setCoachGrantAction", () => {
  type Grant = (args: { parsedInput: { userId: string; plan: string }; ctx: { user: { id: string; role: string } } }) => Promise<unknown>;
  const grant = (plan: string) =>
    (setCoachGrantAction as unknown as Grant)({ parsedInput: { userId: "u2", plan }, ctx: { user: { id: "admin1", role: "admin" } } });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUnique.mockResolvedValue({ id: "u2", email: "review@example.com", onboardingPreferences: null });
  });

  it("offers one coach plan per account, for life, and changes it in place", async () => {
    await expect(grant("coach_elite")).resolves.toEqual({ plan: "coach_elite" });
    const { where, create, update } = mocks.licenseUpsert.mock.calls[0][0];
    expect(where).toEqual({ key: "coach-grant:u2" });
    expect(create).toMatchObject({ key: "coach-grant:u2", userId: "u2", features: { coachPlan: "coach_elite" }, validUntil: null });
    expect(update).toMatchObject({ userId: "u2", features: { coachPlan: "coach_elite" }, validUntil: null });
  });

  it("takes it back", async () => {
    await grant("none");
    expect(mocks.licenseDeleteMany).toHaveBeenCalledWith({ where: { key: "coach-grant:u2" } });
    expect(mocks.licenseUpsert).not.toHaveBeenCalled();
  });
});
