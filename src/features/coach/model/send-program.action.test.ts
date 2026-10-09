import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  programFindFirst: vi.fn(),
  userFindUnique: vi.fn(),
  userFindFirst: vi.fn(),
  enrollmentFindUnique: vi.fn(),
  enrollmentUpsert: vi.fn(),
  enrollmentCreate: vi.fn(),
  blockFindUnique: vi.fn(),
  recordProgramInvitation: vi.fn(),
  sendEmail: vi.fn(),
  getAccess: vi.fn(),
  notifyProgramSent: vi.fn(),
}));

// The action client hands back the handler itself: the test calls it with the signed-in coach as its context
vi.mock("@/shared/api/safe-actions", () => {
  const client = { schema: () => client, action: (handler: unknown) => handler };
  return { ActionError: class ActionError extends Error {}, authenticatedActionClient: client };
});
vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    program: { findFirst: mocks.programFindFirst },
    user: { findUnique: mocks.userFindUnique, findFirst: mocks.userFindFirst },
    userProgramEnrollment: { findUnique: mocks.enrollmentFindUnique, upsert: mocks.enrollmentUpsert, create: mocks.enrollmentCreate },
    coachBlock: { findUnique: mocks.blockFindUnique },
  },
}));
vi.mock("@/shared/lib/mail/sendEmail", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("@/shared/lib/server-url", () => ({ getServerUrl: () => "https://saha-fit.test" }));
vi.mock("@/features/coach/model/program-invitations", () => ({ recordProgramInvitation: mocks.recordProgramInvitation }));
vi.mock("@/features/coach/model/coach-seats", () => ({ isStudentOf: async () => false, countStudents: async () => 0 }));
vi.mock("@/features/billing/server/access.server", () => ({ getAccess: mocks.getAccess }));
vi.mock("@/features/coach/server/coach-notifications.server", () => ({ notifyProgramSent: mocks.notifyProgramSent }));

import { sendProgramToClientAction } from "./send-program.action";

type Context = { user: { id: string; role?: string } };
type Handler = (args: { parsedInput: { programId: string; email: string }; ctx: Context }) => Promise<{ status: string }>;
const send = (email: string) => (sendProgramToClientAction as unknown as Handler)({ parsedInput: { programId: "p1", email }, ctx: { user: { id: "coach" } } });

describe("a coach sends a program", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.programFindFirst.mockResolvedValue({ id: "p1", slug: "force", title: "Force" });
    mocks.userFindUnique.mockResolvedValue({ firstName: "Karim", lastName: "Coach", name: "k", coachLogo: null, onboardingPreferences: { accountType: "coach" } });
    mocks.getAccess.mockResolvedValue({ coachPlan: "pro", maxStudents: 30 });
    mocks.sendEmail.mockResolvedValue(undefined);
    mocks.blockFindUnique.mockResolvedValue(null);
    mocks.notifyProgramSent.mockResolvedValue(undefined);
  });

  const karim = { id: "coach", firstName: "Karim", lastName: "Coach", name: "k" };
  const force = { id: "p1", slug: "force", title: "Force" };

  it("never enrolls an existing member: the program waits for their answer", async () => {
    mocks.userFindFirst.mockResolvedValue({ id: "u1", firstName: "Amina", email: "amina@example.com" });
    mocks.enrollmentFindUnique.mockResolvedValue(null);

    await expect(send("Amina@example.com")).resolves.toEqual({ status: "pending", name: "Amina" });
    expect(mocks.recordProgramInvitation).toHaveBeenCalledWith(expect.anything(), { email: "amina@example.com", programId: "p1", coachId: "coach" });
    expect(mocks.enrollmentUpsert).not.toHaveBeenCalled();
    expect(mocks.enrollmentCreate).not.toHaveBeenCalled();
    expect(mocks.sendEmail.mock.calls[0][0].text).toContain("Accepte-le");
    // ...and finds the invitation in their bell, once it is recorded
    expect(mocks.notifyProgramSent).toHaveBeenCalledWith("u1", karim, force, { enrolled: false });
    expect(mocks.recordProgramInvitation.mock.invocationCallOrder[0]).toBeLessThan(mocks.notifyProgramSent.mock.invocationCallOrder[0]);
  });

  it("sends nothing to a member who blocked the coach, and tells the coach the same as for anyone", async () => {
    mocks.userFindFirst.mockResolvedValue({ id: "u1", firstName: "Amina", email: "amina@example.com" });
    mocks.blockFindUnique.mockResolvedValue({ id: "b1" });

    await expect(send("amina@example.com")).resolves.toEqual({ status: "pending", name: "Amina" });
    expect(mocks.blockFindUnique).toHaveBeenCalledWith({ where: { memberId_coachId: { memberId: "u1", coachId: "coach" } }, select: { id: true } });
    expect(mocks.recordProgramInvitation).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.notifyProgramSent).not.toHaveBeenCalled();
  });

  it("only reminds a member who already follows the program, and tells them in the bell it was sent again", async () => {
    mocks.userFindFirst.mockResolvedValue({ id: "u1", firstName: "Amina", email: "amina@example.com" });
    mocks.enrollmentFindUnique.mockResolvedValue({ id: "e1" });

    await expect(send("amina@example.com")).resolves.toMatchObject({ status: "enrolled", name: "Amina" });
    expect(mocks.recordProgramInvitation).not.toHaveBeenCalled();
    expect(mocks.notifyProgramSent).toHaveBeenCalledWith("u1", karim, force, { enrolled: true });
  });

  it("keeps an invitation for an address without an account, with no bell to tell", async () => {
    mocks.userFindFirst.mockResolvedValue(null);

    await expect(send("new@example.com")).resolves.toEqual({ status: "invited" });
    expect(mocks.recordProgramInvitation).toHaveBeenCalledWith(expect.anything(), { email: "new@example.com", programId: "p1", coachId: "coach" });
    expect(mocks.enrollmentUpsert).not.toHaveBeenCalled();
    expect(mocks.notifyProgramSent).not.toHaveBeenCalled();
  });

  it("sends nothing without a coach plan", async () => {
    mocks.getAccess.mockResolvedValue({ coachPlan: null, maxStudents: 0 });
    await expect(send("amina@example.com")).resolves.toMatchObject({ status: "locked", reason: "coach_plan" });
    expect(mocks.recordProgramInvitation).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.notifyProgramSent).not.toHaveBeenCalled();
  });

  it("sends nothing when the program's title or the coach's name has an objectionable word", async () => {
    mocks.userFindFirst.mockResolvedValue(null);
    mocks.programFindFirst.mockResolvedValue({ id: "p1", slug: "force", title: "Force pour les salopes" });
    await expect(send("new@example.com")).rejects.toThrow("OBJECTIONABLE_TEXT");

    mocks.programFindFirst.mockResolvedValue({ id: "p1", slug: "force", title: "Force" });
    mocks.userFindUnique.mockResolvedValue({ firstName: "Coach", lastName: "Connard", name: "k", coachLogo: null, onboardingPreferences: { accountType: "coach" } });
    await expect(send("new@example.com")).rejects.toThrow("OBJECTIONABLE_NAME");
    expect(mocks.recordProgramInvitation).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();

    // The SahaFit team is not checked
    const asAdmin = { parsedInput: { programId: "p1", email: "new@example.com" }, ctx: { user: { id: "admin", role: "admin" } } };
    await expect((sendProgramToClientAction as unknown as Handler)(asAdmin)).resolves.toEqual({ status: "invited" });
  });

  it("stops sending the same address again and again", async () => {
    mocks.userFindFirst.mockResolvedValue(null);
    const flood = (sendProgramToClientAction as unknown as Handler);
    const once = () => flood({ parsedInput: { programId: "p1", email: "target@example.com" }, ctx: { user: { id: "flooding-coach" } } });
    for (let i = 0; i < 3; i++) await expect(once()).resolves.toMatchObject({ status: "invited" });
    await expect(once()).rejects.toThrow("RATE_LIMITED");
    expect(mocks.sendEmail).toHaveBeenCalledTimes(3);
  });
});
