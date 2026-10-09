import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  blockCoach: vi.fn(),
  unblockCoach: vi.fn(),
  take: vi.fn(),
  findReportedProgram: vi.fn(),
  emailCoachReport: vi.fn(),
  notifyCoachBlocked: vi.fn(),
  notifyProgramReported: vi.fn(),
  clearBlockedCoachNotifications: vi.fn(),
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
vi.mock("@/features/coach/server/coach-notifications.server", () => ({
  notifyCoachBlocked: mocks.notifyCoachBlocked,
  notifyProgramReported: mocks.notifyProgramReported,
  clearBlockedCoachNotifications: mocks.clearBlockedCoachNotifications,
}));

import { blockCoachAction, reportCoachProgramAction, unblockCoachAction } from "./coach-moderation.action";

const member = { id: "u1", email: "amina@example.com", firstName: "Amina", lastName: "K", name: "amina" };
type Handler<I> = (args: { parsedInput: I; ctx: { user: typeof member } }) => Promise<unknown>;
const ctx = { user: member };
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
    mocks.notifyCoachBlocked.mockResolvedValue(2);
    mocks.notifyProgramReported.mockResolvedValue(2);
  });

  it("blocks for the signed-in member only, tells the admins of a new block, and says when there is no such coach", async () => {
    const coach = { id: "c1", name: "Karim B" };
    mocks.blockCoach.mockResolvedValue({ status: "blocked", leftPrograms: 1, created: true, coach });
    await expect(block("c1")).resolves.toEqual({ blocked: true, leftPrograms: 1 });
    expect(mocks.blockCoach).toHaveBeenCalledWith({}, { id: "u1", email: "amina@example.com" }, "c1");
    expect(mocks.notifyCoachBlocked).toHaveBeenCalledWith(member, coach);
    // What the coach sent leaves the member's bell
    expect(mocks.clearBlockedCoachNotifications).toHaveBeenCalledWith("u1", "c1");

    mocks.blockCoach.mockResolvedValue({ status: "not_found" });
    await expect(block("ghost")).rejects.toThrow("NOT_FOUND");
    expect(mocks.notifyCoachBlocked).toHaveBeenCalledTimes(1);
    expect(mocks.clearBlockedCoachNotifications).toHaveBeenCalledTimes(1);
  });

  it("tells the admins nothing again when the coach was already blocked (a second tap, a retry)", async () => {
    mocks.blockCoach.mockResolvedValue({ status: "blocked", leftPrograms: 0, created: false, coach: { id: "c1", name: "Karim B" } });
    await expect(block("c1")).resolves.toEqual({ blocked: true, leftPrograms: 0 });
    expect(mocks.notifyCoachBlocked).not.toHaveBeenCalled();
    expect(mocks.clearBlockedCoachNotifications).toHaveBeenCalledWith("u1", "c1");
  });

  it("still blocks when the admins cannot be told", async () => {
    mocks.blockCoach.mockResolvedValue({ status: "blocked", leftPrograms: 0, created: true, coach: { id: "c1", name: "Karim B" } });
    mocks.notifyCoachBlocked.mockResolvedValue(0);
    await expect(block("c1")).resolves.toEqual({ blocked: true, leftPrograms: 0 });
  });

  it("unblocks for the signed-in member", async () => {
    await expect(unblock("c1")).resolves.toEqual({ unblocked: true });
    expect(mocks.unblockCoach).toHaveBeenCalledWith({}, "u1", "c1");
  });

  it("e-mails the report of another account's program and tells every admin, with the reason", async () => {
    await expect(report("p1", "Propos insultants")).resolves.toEqual({ reported: true });
    expect(mocks.findReportedProgram).toHaveBeenCalledWith("p1", "u1");
    expect(mocks.emailCoachReport).toHaveBeenCalledWith(
      expect.objectContaining({ member: { id: "u1", email: "amina@example.com" }, program, reason: "Propos insultants" }),
    );
    expect(mocks.notifyProgramReported).toHaveBeenCalledWith(member, program, "Propos insultants");
  });

  it("refuses over the hourly limit before looking the program up, and a program of nobody else, telling nobody", async () => {
    mocks.take.mockReturnValueOnce(false);
    await expect(report("p1")).rejects.toThrow("RATE_LIMITED");
    expect(mocks.findReportedProgram).not.toHaveBeenCalled();

    mocks.findReportedProgram.mockResolvedValueOnce(null);
    await expect(report("mine")).rejects.toThrow("NOT_FOUND");
    expect(mocks.emailCoachReport).not.toHaveBeenCalled();
    expect(mocks.notifyProgramReported).not.toHaveBeenCalled();
  });

  it("counts the report as sent when the admins were told in the bell, and fails only when neither way worked", async () => {
    // The e-mail could not leave, but the admins have it: asking the member to send it again would make a second report
    mocks.emailCoachReport.mockRejectedValueOnce(new Error("smtp down"));
    await expect(report("p1")).resolves.toEqual({ reported: true });

    // The bell could not be written, the e-mail left
    mocks.notifyProgramReported.mockResolvedValueOnce(0);
    await expect(report("p1")).resolves.toEqual({ reported: true });

    mocks.emailCoachReport.mockRejectedValueOnce(new Error("smtp down"));
    mocks.notifyProgramReported.mockResolvedValueOnce(0);
    await expect(report("p1")).rejects.toThrow("NOT_SENT");
  });

  it("never writes the reason in the logs", async () => {
    mocks.emailCoachReport.mockRejectedValueOnce(new Error("smtp down"));
    await report("p1", "Secret reason 42");
    const logged = [...vi.mocked(console.error).mock.calls, ...vi.mocked(console.info).mock.calls].flat().join(" ");
    expect(logged).not.toContain("Secret reason 42");
  });
});
