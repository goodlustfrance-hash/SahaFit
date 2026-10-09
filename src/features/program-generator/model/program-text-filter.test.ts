import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  programCount: vi.fn(),
  programCreate: vi.fn(),
  userFindUnique: vi.fn(),
  enrollmentCreate: vi.fn(),
  saveGeneratedProgram: vi.fn(),
}));

// The action client hands back the handler itself: the test calls it with the signed-in member as its context
vi.mock("@/shared/api/safe-actions", () => {
  const client = { schema: () => client, action: (handler: unknown) => handler };
  return { ActionError: class ActionError extends Error {}, authenticatedActionClient: client };
});
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    program: { count: mocks.programCount, create: mocks.programCreate },
    user: { findUnique: mocks.userFindUnique },
    userProgramEnrollment: { create: mocks.enrollmentCreate },
  },
}));
vi.mock("@/features/billing/server/access.server", () => ({ hasPremium: async () => true }));
vi.mock("./save-program", () => ({ saveGeneratedProgram: mocks.saveGeneratedProgram }));

import { generateProgramAction } from "./generate-program.action";
import { createBlankProgramAction } from "./create-blank-program.action";

type User = { id: string; role?: string };
type Run<I> = (args: { parsedInput: I; ctx: { user: User } }) => Promise<unknown>;
const generate = (title: string, user: User = { id: "u1", role: "user" }) =>
  (generateProgramAction as unknown as Run<Record<string, unknown>>)({ parsedInput: { level: "beginner", title }, ctx: { user } });
const blank = (title: string, user: User = { id: "u1", role: "user" }) =>
  (createBlankProgramAction as unknown as Run<Record<string, unknown>>)({
    parsedInput: { title, weeks: 1, sessionsPerWeek: 1 },
    ctx: { user },
  });

const coach = (firstName: string) => ({
  firstName,
  lastName: "",
  name: "",
  onboardingPreferences: { accountType: "coach" },
  coachLogo: null,
});

describe("the word filter on a program's creation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.programCount.mockResolvedValue(0);
    mocks.userFindUnique.mockResolvedValue(coach("Karim"));
    mocks.saveGeneratedProgram.mockResolvedValue({ id: "p1", slug: "force-1", sessions: 3, exercises: 18 });
    mocks.programCreate.mockResolvedValue({ id: "p2", slug: "force-2" });
  });

  it("refuses a generated program whose title has an objectionable word", async () => {
    await expect(generate("Programme de pute")).rejects.toThrow("OBJECTIONABLE_TEXT");
    expect(mocks.saveGeneratedProgram).not.toHaveBeenCalled();
    await expect(generate("Programme de force")).resolves.toMatchObject({ slug: "force-1" });
  });

  it("refuses a generated program that would show the coach's objectionable name to their clients", async () => {
    mocks.userFindUnique.mockResolvedValue(coach("Connard"));
    await expect(generate("Force")).rejects.toThrow("OBJECTIONABLE_NAME");
    expect(mocks.saveGeneratedProgram).not.toHaveBeenCalled();
  });

  it("refuses a blank program whose title has an objectionable word", async () => {
    await expect(blank("Les salopes")).rejects.toThrow("OBJECTIONABLE_TEXT");
    expect(mocks.programCreate).not.toHaveBeenCalled();
    await expect(blank("Ma prépa")).resolves.toEqual({ slug: "force-2" });
  });

  it("does not check an administrator", async () => {
    const admin = { id: "a1", role: "admin" };
    await expect(generate("Programme de pute", admin)).resolves.toMatchObject({ slug: "force-1" });
    await expect(blank("Les salopes", admin)).resolves.toEqual({ slug: "force-2" });
  });
});
