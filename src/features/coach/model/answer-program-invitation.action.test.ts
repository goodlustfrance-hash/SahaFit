import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  acceptProgramInvitation: vi.fn(),
  declineProgramInvitation: vi.fn(),
  notifyInvitationAnswered: vi.fn(),
}));

// The action client hands back the handler itself: the test calls it with the signed-in member as its context
vi.mock("@/shared/api/safe-actions", () => {
  const client = { schema: () => client, action: (handler: unknown) => handler };
  return { ActionError: class ActionError extends Error {}, authenticatedActionClient: client };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/coach/model/program-invitations", () => ({
  acceptProgramInvitation: mocks.acceptProgramInvitation,
  declineProgramInvitation: mocks.declineProgramInvitation,
}));
vi.mock("@/features/coach/server/coach-notifications.server", () => ({ notifyInvitationAnswered: mocks.notifyInvitationAnswered }));

import { acceptProgramInvitationAction, declineProgramInvitationAction } from "./answer-program-invitation.action";

type Handler = (args: { parsedInput: { invitationId: string }; ctx: { user: typeof member } }) => Promise<unknown>;
const member = { id: "u1", email: "amina@example.com", firstName: "Amina", lastName: "K", name: "amina" };
const answer = (action: unknown, invitationId: string) => (action as Handler)({ parsedInput: { invitationId }, ctx: { user: member } });
const accept = (invitationId: string) => answer(acceptProgramInvitationAction, invitationId);
const decline = (invitationId: string) => answer(declineProgramInvitationAction, invitationId);

const answered = { coachId: "c1", program: { id: "p1", slug: "force", title: "Force" } };

describe("a member answers a coach's invitation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.notifyInvitationAnswered.mockResolvedValue(undefined);
  });

  it("accepts for the signed-in member only, and tells the coach", async () => {
    mocks.acceptProgramInvitation.mockResolvedValue({ status: "accepted", programId: "p1", answered });
    await expect(accept("inv1")).resolves.toEqual({ accepted: true });
    expect(mocks.acceptProgramInvitation).toHaveBeenCalledWith({}, { id: "u1", email: "amina@example.com" }, "inv1");
    expect(mocks.notifyInvitationAnswered).toHaveBeenCalledWith(member, "accepted", answered);
  });

  it("tells the coach nothing when another request answered the same invitation at the same moment", async () => {
    mocks.acceptProgramInvitation.mockResolvedValue({ status: "accepted", programId: "p1", answered: null });
    await expect(accept("inv1")).resolves.toEqual({ accepted: true });
    expect(mocks.notifyInvitationAnswered).not.toHaveBeenCalled();
  });

  it("refuses an invitation that is not the member's (or no longer there), telling nobody", async () => {
    mocks.acceptProgramInvitation.mockResolvedValue({ status: "not_found" });
    await expect(accept("inv9")).rejects.toThrow("NOT_FOUND");
    mocks.declineProgramInvitation.mockResolvedValue(null);
    await expect(decline("inv9")).rejects.toThrow("NOT_FOUND");
    expect(mocks.notifyInvitationAnswered).not.toHaveBeenCalled();
  });

  it("declines and tells the coach", async () => {
    mocks.declineProgramInvitation.mockResolvedValue(answered);
    await expect(decline("inv1")).resolves.toEqual({ declined: true });
    expect(mocks.declineProgramInvitation).toHaveBeenCalledWith({}, { id: "u1", email: "amina@example.com" }, "inv1");
    expect(mocks.notifyInvitationAnswered).toHaveBeenCalledWith(member, "declined", answered);
  });

  it("answers only once the answer is written", async () => {
    mocks.declineProgramInvitation.mockRejectedValue(new Error("db down"));
    await expect(decline("inv1")).rejects.toThrow("db down");
    expect(mocks.notifyInvitationAnswered).not.toHaveBeenCalled();
  });
});
