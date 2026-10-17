import { beforeEach, describe, expect, it, vi } from "vitest";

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

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/shared/lib/analytics/server", () => ({ setupAnalytics: vi.fn() }));
vi.mock("@/shared/lib/analytics/events", () => ({ LogEvents: {} }));
vi.mock("@/features/auth/lib/better-auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/features/billing/server/program-access.server", () => ({ programEnrollGate: mocks.programEnrollGate }));
vi.mock("@/features/coach/server/coach-notifications.server", () => ({ notifyInvitationAnswered: mocks.notifyInvitationAnswered }));
vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    userProgramEnrollment: { findUnique: mocks.enrollmentFindUnique, create: mocks.enrollmentCreate },
    program: { findUnique: mocks.programFindUnique, update: mocks.programUpdate },
    programInvitation: { deleteMany: mocks.invitationDeleteMany },
  },
}));

import { notBannedOwnerWhere } from "../lib/banned-owner";
import { enrollInProgram } from "./enroll-program.action";

const member = { id: "u1", email: "Amina@example.com", firstName: "Amina", lastName: "K", name: "amina" };

describe("a member joins a program from its page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ user: member });
    mocks.enrollmentFindUnique.mockResolvedValue(null);
    mocks.programFindUnique.mockResolvedValue({ ownerId: "c1", level: "BEGINNER", owner: { firstName: "Karim", lastName: "B", name: "k" } });
    mocks.programEnrollGate.mockResolvedValue("ok");
    mocks.enrollmentCreate.mockResolvedValue({ id: "e1", program: { slug: "force", title: "Force" } });
    mocks.programUpdate.mockResolvedValue({});
    mocks.notifyInvitationAnswered.mockResolvedValue(undefined);
  });

  it("answers the coach's invitation by joining: the coach is told it was accepted", async () => {
    mocks.invitationDeleteMany.mockResolvedValue({ count: 1 });
    await expect(enrollInProgram("p1", { acceptCoach: true })).resolves.toMatchObject({ isNew: true, locked: null });
    expect(mocks.invitationDeleteMany).toHaveBeenCalledWith({ where: { programId: "p1", email: "amina@example.com" } });
    expect(mocks.notifyInvitationAnswered).toHaveBeenCalledWith(member, "accepted", {
      coachId: "c1",
      program: { id: "p1", slug: "force", title: "Force" },
    });
  });

  it("tells the coach nothing when there was no invitation to answer", async () => {
    mocks.invitationDeleteMany.mockResolvedValue({ count: 0 });
    await enrollInProgram("p1", { acceptCoach: true });
    expect(mocks.notifyInvitationAnswered).not.toHaveBeenCalled();
  });

  it("tells nobody when the member already follows it, or may not join it", async () => {
    mocks.enrollmentFindUnique.mockResolvedValueOnce({ id: "e1" });
    await expect(enrollInProgram("p1")).resolves.toMatchObject({ isNew: false });

    mocks.programEnrollGate.mockResolvedValueOnce("needs_consent");
    await expect(enrollInProgram("p1")).resolves.toMatchObject({ locked: "needs_consent" });

    expect(mocks.invitationDeleteMany).not.toHaveBeenCalled();
    expect(mocks.notifyInvitationAnswered).not.toHaveBeenCalled();
  });

  it("does not find the program of a banned coach: nobody joins it until the ban ends", async () => {
    mocks.programFindUnique.mockResolvedValueOnce(null);
    await expect(enrollInProgram("p1", { acceptCoach: true })).rejects.toThrow("Program not found");
    expect(mocks.programFindUnique.mock.calls[0][0].where).toEqual({ id: "p1", AND: [notBannedOwnerWhere(expect.any(Date))] });
    expect(mocks.enrollmentCreate).not.toHaveBeenCalled();
  });

  it("tells no coach for a catalogue program", async () => {
    mocks.programFindUnique.mockResolvedValue({ ownerId: null, level: "BEGINNER", owner: null });
    await enrollInProgram("p2");
    expect(mocks.invitationDeleteMany).not.toHaveBeenCalled();
    expect(mocks.notifyInvitationAnswered).not.toHaveBeenCalled();
  });
});
