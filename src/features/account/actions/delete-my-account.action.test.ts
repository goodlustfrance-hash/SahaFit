import { beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({ cancelStripeSubscriptions: vi.fn(), transaction: vi.fn() }));

// The action client hands back the handler itself: the test calls it with the signed-in member as its context
vi.mock("@/shared/api/safe-actions", () => {
  const client = { schema: () => client, action: (handler: unknown) => handler };
  return { ActionError: class ActionError extends Error {}, authenticatedActionClient: client };
});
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
      license: deleteMany(),
      user: { delete: vi.fn() },
    },
  };
});

import { deleteMyAccountAction } from "./delete-my-account.action";

type User = { id: string; email: string; role: string };
type Handler = (args: { parsedInput: { confirmEmail: string }; ctx: { user: User } }) => Promise<{ ok: true }>;
const run = deleteMyAccountAction as unknown as Handler;

const member: User = { id: "u1", email: "Lea@example.com", role: "user" };
const deleteAs = (user: User, confirmEmail = user.email) => run({ parsedInput: { confirmEmail }, ctx: { user } });

// How cancelStripeSubscriptions fails: Stripe cannot cancel, or the database read of the billed subscriptions before it
const stripeDown = new Stripe.errors.StripeConnectionError({ message: "An error occurred with our connection to Stripe." });
const databaseDown = new Prisma.PrismaClientKnownRequestError("Timed out fetching a new connection from the connection pool.", {
  code: "P2024",
  clientVersion: "test",
});

describe("deleteMyAccountAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.cancelStripeSubscriptions.mockResolvedValue(0);
    mocks.transaction.mockResolvedValue([]);
  });

  it("deletes the account of the member who typed their own address", async () => {
    await expect(deleteAs(member, "lea@example.com")).resolves.toEqual({ ok: true });
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
  });

  it("refuses another address and an administrator without deleting anything", async () => {
    await expect(deleteAs(member, "someone@example.com")).rejects.toThrow(/^EMAIL_MISMATCH$/);
    await expect(deleteAs({ ...member, role: "admin" })).rejects.toThrow(/^ADMIN$/);
    expect(mocks.cancelStripeSubscriptions).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("blames the subscription only when Stripe could not cancel it", async () => {
    mocks.cancelStripeSubscriptions.mockRejectedValue(stripeDown);
    await expect(deleteAs(member)).rejects.toThrow(/^BILLING$/);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("gives the generic error for any other failure", async () => {
    mocks.transaction.mockRejectedValue(
      new Error("Foreign key constraint violated on the constraint: `user_program_enrollments_programId_fkey`"),
    );
    await expect(deleteAs(member)).rejects.toThrow(/^FAILED$/);
  });

  it("gives the generic error when the subscriptions cannot be read: the database is not Stripe", async () => {
    mocks.cancelStripeSubscriptions.mockRejectedValue(databaseDown);
    await expect(deleteAs(member)).rejects.toThrow(/^FAILED$/);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});
