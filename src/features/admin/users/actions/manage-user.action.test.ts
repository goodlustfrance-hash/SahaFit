import { beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({ cancelStripeSubscriptions: vi.fn(), transaction: vi.fn(), findUnique: vi.fn() }));

// The action client hands back the handler itself (the admin check is skipped): the test calls it with an admin context
vi.mock("@/shared/api/safe-actions", () => {
  const client = { use: () => client, schema: () => client, action: (handler: unknown) => handler };
  return { ActionError: class ActionError extends Error {}, authenticatedActionClient: client };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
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
      subscription: deleteMany(),
      feedbacks: deleteMany(),
      user: { delete: vi.fn(), findUnique: mocks.findUnique },
    },
  };
});

import { deleteUserAction } from "./manage-user.action";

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
