import path from "path";
import fs from "fs";

import { beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  cancelStripeSubscriptions: vi.fn(),
  revokeAppleTokens: vi.fn(),
  // What cancelStripeSubscriptions throws when a subscription is billed but STRIPE_SECRET_KEY is not set
  BillingError: class BillingError extends Error {},
}));
const prisma = vi.hoisted(() => {
  // Each query returns what it was asked for, so the test reads the steps of the transaction in order
  const query = (model: string, action: string) => vi.fn((args: unknown) => ({ model, action, args }));
  return {
    $transaction: vi.fn(),
    userSessionProgress: { deleteMany: query("UserSessionProgress", "deleteMany") },
    userProgramEnrollment: { deleteMany: query("UserProgramEnrollment", "deleteMany") },
    workoutSession: { deleteMany: query("WorkoutSession", "deleteMany") },
    programSessionExercise: { deleteMany: query("ProgramSessionExercise", "deleteMany") },
    exercise: { deleteMany: query("Exercise", "deleteMany"), updateMany: query("Exercise", "updateMany") },
    subscription: { deleteMany: query("Subscription", "deleteMany") },
    feedbacks: { deleteMany: query("Feedbacks", "deleteMany") },
    license: { deleteMany: query("License", "deleteMany") },
    user: { delete: query("User", "delete") },
  };
});
vi.mock("@/shared/lib/prisma", () => ({ prisma }));
vi.mock("@/features/auth/server/apple-tokens.server", () => ({ revokeAppleTokens: mocks.revokeAppleTokens }));
vi.mock("@/features/billing/server/billing.server", () => ({
  BillingError: mocks.BillingError,
  cancelStripeSubscriptions: mocks.cancelStripeSubscriptions,
}));

import { deleteAccount, StripeCancellationError } from "./delete-account.server";

import { BillingError } from "@/features/billing/server/billing.server";

interface Step {
  model: string;
  action: string;
  args: unknown;
}

const steps = () => prisma.$transaction.mock.calls[0][0] as Step[];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cancelStripeSubscriptions.mockResolvedValue(0);
  mocks.revokeAppleTokens.mockResolvedValue(0);
  prisma.$transaction.mockImplementation(async (queries: unknown[]) => queries);
});

describe("deleteAccount", () => {
  it("cancels the Stripe subscriptions, then deletes everything in one transaction, the user last", async () => {
    mocks.cancelStripeSubscriptions.mockResolvedValue(1);
    await deleteAccount("u1");
    expect(mocks.cancelStripeSubscriptions).toHaveBeenCalledWith("u1");
    expect(mocks.cancelStripeSubscriptions.mock.invocationCallOrder[0]).toBeLessThan(prisma.$transaction.mock.invocationCallOrder[0]);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(steps().at(-1)).toEqual({ model: "User", action: "delete", args: { where: { id: "u1" } } });
  });

  it("frees the programs the user owns from the other members' enrollments and progress first", async () => {
    await deleteAccount("u1");
    const [progress, enrollments] = steps();
    expect(progress).toEqual({
      model: "UserSessionProgress",
      action: "deleteMany",
      args: { where: { session: { week: { program: { ownerId: "u1" } } } } },
    });
    expect(enrollments).toEqual({ model: "UserProgramEnrollment", action: "deleteMany", args: { where: { program: { ownerId: "u1" } } } });
  });

  it("deletes the member's feedback instead of keeping the message and the e-mail unlinked", async () => {
    await deleteAccount("u1");
    expect(steps()).toContainEqual({ model: "Feedbacks", action: "deleteMany", args: { where: { userId: "u1" } } });
  });

  it("deletes the coach plan an administrator offered with the account", async () => {
    await deleteAccount("u1");
    expect(steps()).toContainEqual({ model: "License", action: "deleteMany", args: { where: { userId: "u1" } } });
  });

  it("takes a coach's own exercises away, keeping only the name of those in other members' history", async () => {
    await deleteAccount("u1");
    const models = steps().map((step) => `${step.model}.${step.action}`);
    expect(models.indexOf("ProgramSessionExercise.deleteMany")).toBeLessThan(models.indexOf("Exercise.deleteMany"));
    expect(steps()).toContainEqual({
      model: "Exercise",
      action: "deleteMany",
      args: { where: { ownerId: "u1", WorkoutSessionExercise: { none: {} } } },
    });
    const kept = steps().find((step) => step.model === "Exercise" && step.action === "updateMany");
    expect(kept?.args).toMatchObject({ where: { ownerId: "u1" }, data: { ownerId: null, fullVideoUrl: null, fullVideoImageUrl: null } });
  });

  it("deletes nothing when Stripe cannot cancel a billed subscription", async () => {
    const down = new Stripe.errors.StripeConnectionError({ message: "An error occurred with our connection to Stripe." });
    mocks.cancelStripeSubscriptions.mockRejectedValue(down);
    const failure = await deleteAccount("u1").catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(StripeCancellationError);
    expect((failure as Error).cause).toBe(down);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    // Nothing is deleted, so the member's Apple sign-in keeps working
    expect(mocks.revokeAppleTokens).not.toHaveBeenCalled();
  });

  it("revokes the member's Apple tokens after Stripe and before the deletion", async () => {
    await deleteAccount("u1");
    expect(mocks.revokeAppleTokens).toHaveBeenCalledWith("u1");
    expect(mocks.cancelStripeSubscriptions.mock.invocationCallOrder[0]).toBeLessThan(mocks.revokeAppleTokens.mock.invocationCallOrder[0]);
    expect(mocks.revokeAppleTokens.mock.invocationCallOrder[0]).toBeLessThan(prisma.$transaction.mock.invocationCallOrder[0]);
  });

  it("deletes nothing when a subscription is billed but Stripe is not configured", async () => {
    mocks.cancelStripeSubscriptions.mockRejectedValue(new BillingError("not_configured"));
    await expect(deleteAccount("u1")).rejects.toBeInstanceOf(StripeCancellationError);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("lets a failure to read the subscriptions through as it is: the database is not Stripe", async () => {
    const timeout = new Prisma.PrismaClientKnownRequestError("Timed out fetching a new connection from the connection pool.", {
      code: "P2024",
      clientVersion: "test",
    });
    mocks.cancelStripeSubscriptions.mockRejectedValue(timeout);
    const failure = await deleteAccount("u1").catch((error: unknown) => error);
    expect(failure).toBe(timeout);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("lets a database failure through as it is: it is not a Stripe failure", async () => {
    prisma.$transaction.mockRejectedValue(new Error("Foreign key constraint violated"));
    const failure = await deleteAccount("u1").catch((error: unknown) => error);
    expect(failure).not.toBeInstanceOf(StripeCancellationError);
    expect((failure as Error).message).toBe("Foreign key constraint violated");
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The foreign keys as the migrations create them: a new relation that would block the deletion of a real account, or
// keep a member's data after it, makes these tests fail.
// ---------------------------------------------------------------------------------------------------------------

interface ForeignKey {
  name: string;
  table: string;
  column: string;
  references: string;
  onDelete: string;
}

const prismaDir = path.join(process.cwd(), "prisma");

function foreignKeys(): ForeignKey[] {
  const keys = new Map<string, ForeignKey>();
  const migrations = fs.readdirSync(path.join(prismaDir, "migrations")).sort();
  for (const migration of migrations) {
    const file = path.join(prismaDir, "migrations", migration, "migration.sql");
    if (!fs.existsSync(file)) continue;
    const sql = fs.readFileSync(file, "utf8");
    const statement = new RegExp(
      [
        "ALTER TABLE \"(\\w+)\" ",
        "(?:ADD CONSTRAINT \"(\\w+)\" FOREIGN KEY \\(\"(\\w+)\"\\) REFERENCES \"(\\w+)\"\\(\"\\w+\"\\)",
        "(?: ON DELETE (CASCADE|RESTRICT|SET NULL|SET DEFAULT|NO ACTION))?",
        "|DROP CONSTRAINT \"(\\w+)\")",
      ].join(""),
      "g",
    );
    let added = 0;
    for (const [, table, name, column, references, onDelete, dropped] of sql.matchAll(statement)) {
      if (dropped) {
        keys.delete(dropped);
        continue;
      }
      added += 1;
      // PostgreSQL's default is NO ACTION, which blocks like RESTRICT
      keys.set(name, { name, table, column, references, onDelete: onDelete ?? "NO ACTION" });
    }
    // Every foreign key of the file was understood (none on several columns, none written inside a CREATE TABLE)
    expect(added, migration).toBe(sql.match(/FOREIGN KEY/g)?.length ?? 0);
  }
  return [...keys.values()];
}

/** Tables whose rows can disappear with a user: the user, then everything that cascades from it. */
function cascadingTables(keys: ForeignKey[]): Set<string> {
  const tables = new Set(["user"]);
  let grown = true;
  while (grown) {
    grown = false;
    for (const key of keys) {
      if (key.onDelete === "CASCADE" && tables.has(key.references) && !tables.has(key.table)) {
        tables.add(key.table);
        grown = true;
      }
    }
  }
  return tables;
}

/** Database table of a Prisma model (its @@map). */
function tableOf(model: string): string {
  const schema = fs.readFileSync(path.join(prismaDir, "schema.prisma"), "utf8");
  const block = schema.match(new RegExp(`^model ${model} \\{([\\s\\S]*?)^\\}`, "m"));
  if (!block) throw new Error(`No model ${model} in schema.prisma`);
  return block[1].match(/@@map\("(\w+)"\)/)?.[1] ?? model;
}

/** Tables deleteAccount clears itself, before deleting the user. */
async function clearedTables(): Promise<Set<string>> {
  await deleteAccount("u1");
  return new Set(steps().map((step) => tableOf(step.model)));
}

describe("deleteAccount against the foreign keys of the migrations", () => {
  it("clears every row that would block the deletion (ON DELETE RESTRICT / NO ACTION towards a deleted row)", async () => {
    const keys = foreignKeys();
    const deleted = cascadingTables(keys);
    const cleared = await clearedTables();
    const blocking = keys.filter((key) => (key.onDelete === "RESTRICT" || key.onDelete === "NO ACTION") && deleted.has(key.references));
    // The known ones, so that a parser that finds nothing does not pass
    expect(blocking.map((key) => key.name)).toEqual(
      expect.arrayContaining([
        "workout_sessions_userId_fkey",
        "subscriptions_userId_fkey",
        "user_program_enrollments_programId_fkey",
        "user_session_progress_sessionId_fkey",
      ]),
    );
    expect(blocking.filter((key) => !cleared.has(key.table)).map((key) => key.name)).toEqual([]);
  });

  it("only unlinks the rows that hold nothing of the member (ON DELETE SET NULL)", async () => {
    const keys = foreignKeys();
    const deleted = cascadingTables(keys);
    const cleared = await clearedTables();
    const unlinked = keys
      .filter((key) => key.onDelete === "SET NULL" && deleted.has(key.references) && !cleared.has(key.table))
      .map((key) => `${key.table}.${key.column}`)
      .sort();
    expect(unlinked).toEqual([
      // Alerts drawn from the member's conversations go with the member (ai_signals.userId cascades)
      "ai_signals.conversationId",
      // Another member's alert stays, without the coach or admin who handled it
      "ai_signals.handledById",
      // An announcement is the team's text, sent to every member: it stays, without the admin who wrote it
      "announcements.authorId",
    ]);
  });
});
