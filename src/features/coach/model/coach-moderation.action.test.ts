import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  blockCoach: vi.fn(),
  unblockCoach: vi.fn(),
  take: vi.fn(),
  findReportedProgram: vi.fn(),
  emailCoachReport: vi.fn(),
}));

// The action client hands back the handler itself: the test calls it with the signed-in member as its context
vi.mock("@/shared/api/safe-actions", () => {
  const client = { schema: () => client, action: (handler: unknown) => handler };
  return { ActionError: class ActionError extends Error {}, authenticatedActionClient: client };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/coach/model/coach-blocks", () => ({ blockCoach: mocks.blockCoach, unblockCoach: mocks.unblockCoach }));
vi.mock("@/features/coach/server/coach-report.server", () => ({
  COACH_REPORT_REASON_MAX: 500,
  coachReportLimiter: { take: mocks.take },
  findReportedProgram: mocks.findReportedProgram,
  emailCoachReport: mocks.emailCoachReport,
}));

import { blockCoachAction, reportCoachProgramAction, unblockCoachAction } from "./coach-moderation.action";

type Handler<I> = (args: { parsedInput: I; ctx: { user: { id: string; email: string } } }) => Promise<unknown>;
const ctx = { user: { id: "u1", email: "amina@example.com" } };
const block = (coachId: string) => (blockCoachAction as unknown as Handler<{ coachId: string }>)({ parsedInput: { coachId }, ctx });
const unblock = (coachId: string) => (unblockCoachAction as unknown as Handler<{ coachId: string }>)({ parsedInput: { coachId }, ctx });
const report = (programId: string, reason?: string) =>
  (reportCoachProgramAction as unknown as Handler<{ programId: string; reason?: string }>)({ parsedInput: { programId, reason }, ctx });

const program = { id: "p1", slug: "s", title: "T", coach: { id: "c1", email: "c@d.e", name: "C" } };

describe("a member reports or blocks a coach", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    mocks.take.mockReturnValue(true);
    mocks.findReportedProgram.mockResolvedValue(program);
    mocks.emailCoachReport.mockResolvedValue(undefined);
  });

  it("blocks for the signed-in member only, and says when there is no such coach", async () => {
    mocks.blockCoach.mockResolvedValue({ status: "blocked", leftPrograms: 1 });
    await expect(block("c1")).resolves.toEqual({ blocked: true, leftPrograms: 1 });
    expect(mocks.blockCoach).toHaveBeenCalledWith({}, { id: "u1", email: "amina@example.com" }, "c1");

    mocks.blockCoach.mockResolvedValue({ status: "not_found" });
    await expect(block("ghost")).rejects.toThrow("NOT_FOUND");
  });

  it("unblocks for the signed-in member", async () => {
    await expect(unblock("c1")).resolves.toEqual({ unblocked: true });
    expect(mocks.unblockCoach).toHaveBeenCalledWith({}, "u1", "c1");
  });

  it("e-mails the report of another account's program, with the reason", async () => {
    await expect(report("p1", "Propos insultants")).resolves.toEqual({ reported: true });
    expect(mocks.findReportedProgram).toHaveBeenCalledWith("p1", "u1");
    expect(mocks.emailCoachReport).toHaveBeenCalledWith(
      expect.objectContaining({ member: { id: "u1", email: "amina@example.com" }, program, reason: "Propos insultants" }),
    );
  });

  it("refuses over the hourly limit before looking the program up, a program of nobody else, and says when the e-mail failed", async () => {
    mocks.take.mockReturnValueOnce(false);
    await expect(report("p1")).rejects.toThrow("RATE_LIMITED");
    expect(mocks.findReportedProgram).not.toHaveBeenCalled();

    mocks.findReportedProgram.mockResolvedValueOnce(null);
    await expect(report("mine")).rejects.toThrow("NOT_FOUND");

    mocks.emailCoachReport.mockRejectedValueOnce(new Error("smtp down"));
    await expect(report("p1")).rejects.toThrow("NOT_SENT");
  });
});
