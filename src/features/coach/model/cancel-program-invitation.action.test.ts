import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  deleteMany: vi.fn(),
  notifyInvitationWithdrawn: vi.fn(),
}));

// The action client hands back the handler itself: the test calls it with the signed-in coach as its context
vi.mock("@/shared/api/safe-actions", () => {
  const client = { schema: () => client, action: (handler: unknown) => handler };
  return { authenticatedActionClient: client };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: { programInvitation: { findFirst: mocks.findFirst, deleteMany: mocks.deleteMany } } }));
vi.mock("@/features/coach/server/coach-notifications.server", () => ({ notifyInvitationWithdrawn: mocks.notifyInvitationWithdrawn }));

import { cancelProgramInvitationAction } from "./cancel-program-invitation.action";

type Handler = (args: { parsedInput: { invitationId: string }; ctx: { user: { id: string } } }) => Promise<unknown>;
const cancel = (invitationId: string, coachId = "c1") =>
  (cancelProgramInvitationAction as unknown as Handler)({ parsedInput: { invitationId }, ctx: { user: { id: coachId } } });

describe("a coach withdraws an invitation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.notifyInvitationWithdrawn.mockResolvedValue(undefined);
  });

  it("removes only the coach's own invitation, and the member's notification of it", async () => {
    const invitation = { email: "amina@example.com", programId: "p1", coachId: "c1" };
    mocks.findFirst.mockResolvedValue(invitation);
    mocks.deleteMany.mockResolvedValue({ count: 1 });
    await expect(cancel("inv-1")).resolves.toEqual({ cancelled: true });
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { id: "inv-1", coachId: "c1" } });
    expect(mocks.findFirst.mock.calls[0][0].where).toEqual({ id: "inv-1", coachId: "c1" });
    expect(mocks.notifyInvitationWithdrawn).toHaveBeenCalledWith(invitation);
  });

  it("clears nothing for an invitation of another coach, or one already gone", async () => {
    mocks.findFirst.mockResolvedValue(null);
    mocks.deleteMany.mockResolvedValue({ count: 0 });
    await expect(cancel("inv-2")).resolves.toEqual({ cancelled: false });

    // Answered by the member meanwhile: the request that removed it did the rest
    mocks.findFirst.mockResolvedValue({ email: "a@b.c", programId: "p1", coachId: "c1" });
    await cancel("inv-3");
    expect(mocks.notifyInvitationWithdrawn).not.toHaveBeenCalled();
  });
});
