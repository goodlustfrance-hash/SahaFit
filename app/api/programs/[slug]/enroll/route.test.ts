import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  enrollmentFindUnique: vi.fn(),
  enrollmentCreate: vi.fn(),
  programFindUnique: vi.fn(),
  programUpdate: vi.fn(),
  invitationDeleteMany: vi.fn(),
  programEnrollGate: vi.fn(),
  notifyInvitationAnswered: vi.fn(),
}));

vi.mock("@/shared/api/mobile-auth", () => ({ getMobileCompatibleSession: mocks.getSession }));
vi.mock("@/features/billing/server/program-access.server", () => ({ programEnrollGate: mocks.programEnrollGate }));
vi.mock("@/features/coach/server/coach-notifications.server", () => ({ notifyInvitationAnswered: mocks.notifyInvitationAnswered }));
vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    userProgramEnrollment: { findUnique: mocks.enrollmentFindUnique, create: mocks.enrollmentCreate },
    program: { findUnique: mocks.programFindUnique, update: mocks.programUpdate },
    programInvitation: { deleteMany: mocks.invitationDeleteMany },
  },
}));

import { POST } from "./route";

const member = { id: "u1", email: "Amina@example.com", firstName: "Amina", lastName: "K", name: "amina" };
const coachProgram = { id: "p1", slug: "force", title: "Force", participantCount: 3, ownerId: "c1", level: "BEGINNER" };

const enroll = (body: unknown = { acceptCoach: true }) =>
  POST(new NextRequest("http://localhost/api/programs/force/enroll", { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ slug: "force" }),
  });

/** The JSON enroll API of the store apps answers an invitation the same way as the website (enroll-program.action.ts) */
describe("POST /api/programs/[slug]/enroll", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ user: member });
    mocks.enrollmentFindUnique.mockResolvedValue(null);
    mocks.programFindUnique.mockResolvedValue(coachProgram);
    mocks.programEnrollGate.mockResolvedValue("ok");
    mocks.enrollmentCreate.mockResolvedValue({ id: "e1", userId: "u1", programId: "p1" });
    mocks.programUpdate.mockResolvedValue({ participantCount: 4 });
    mocks.notifyInvitationAnswered.mockResolvedValue(undefined);
  });

  it("answers the coach's invitation by joining: the coach is told it was accepted", async () => {
    mocks.invitationDeleteMany.mockResolvedValue({ count: 1 });
    const response = await enroll();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ isNew: true, totalEnrollments: 4 });
    expect(mocks.invitationDeleteMany).toHaveBeenCalledWith({ where: { programId: "p1", email: "amina@example.com" } });
    expect(mocks.notifyInvitationAnswered).toHaveBeenCalledWith(member, "accepted", {
      coachId: "c1",
      program: { id: "p1", slug: "force", title: "Force" },
    });
  });

  it("tells the coach nothing when there was no invitation to answer", async () => {
    mocks.invitationDeleteMany.mockResolvedValue({ count: 0 });
    await enroll();
    expect(mocks.notifyInvitationAnswered).not.toHaveBeenCalled();
  });

  it("tells nobody when the member already follows it, or may not join it, or it is a catalogue program", async () => {
    mocks.enrollmentFindUnique.mockResolvedValueOnce({ id: "e1" });
    expect(await (await enroll()).json()).toMatchObject({ isNew: false });

    mocks.programEnrollGate.mockResolvedValueOnce("needs_consent");
    expect((await enroll({})).status).toBe(409);

    mocks.programFindUnique.mockResolvedValueOnce({ ...coachProgram, ownerId: null });
    expect((await enroll()).status).toBe(200);

    expect(mocks.invitationDeleteMany).not.toHaveBeenCalled();
    expect(mocks.notifyInvitationAnswered).not.toHaveBeenCalled();
  });
});
