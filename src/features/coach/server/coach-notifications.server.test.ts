import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  notify: vi.fn(),
  notifyAdmins: vi.fn(),
  markNotificationsReadAbout: vi.fn(),
  removeNotificationsFrom: vi.fn(),
  userFindFirst: vi.fn(),
}));

vi.mock("@/features/notifications/server/notify.server", () => ({
  notify: mocks.notify,
  notifyAdmins: mocks.notifyAdmins,
  markNotificationsReadAbout: mocks.markNotificationsReadAbout,
  removeNotificationsFrom: mocks.removeNotificationsFrom,
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma: { user: { findFirst: mocks.userFindFirst } } }));

import {
  clearBlockedCoachNotifications,
  coachBlockedNoticeLimiter,
  notifyCoachBlocked,
  notifyInvitationAnswered,
  notifyInvitationWithdrawn,
  notifyProgramReported,
  notifyProgramSent,
} from "./coach-notifications.server";

const coach = { id: "c1", firstName: "Karim", lastName: "Benali", name: "karim" };
const member = { id: "u1", firstName: "Amina", lastName: "", name: "amina", email: "amina@example.com" };
const program = { id: "p1", slug: "force-3-jours", title: "Force 3 jours" };

describe("what the coach features put in the bell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.notify.mockResolvedValue(true);
    mocks.notifyAdmins.mockResolvedValue(2);
    mocks.markNotificationsReadAbout.mockResolvedValue(undefined);
    mocks.removeNotificationsFrom.mockResolvedValue(undefined);
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("invites a member who does not follow the program yet, and tells one who does that it was sent again", async () => {
    await notifyProgramSent("u1", coach, program, { enrolled: false });
    expect(mocks.notify).toHaveBeenLastCalledWith(
      "u1",
      "program_invited",
      { coachName: "Karim Benali", programTitle: "Force 3 jours", programSlug: "force-3-jours" },
      { actorId: "c1", programId: "p1" },
    );

    await notifyProgramSent("u1", coach, program, { enrolled: true });
    expect(mocks.notify).toHaveBeenLastCalledWith("u1", "program_added", expect.objectContaining({ coachName: "Karim Benali" }), {
      actorId: "c1",
      programId: "p1",
    });
  });

  it("names the coach by their account name when they gave no first and last name", async () => {
    await notifyProgramSent("u1", { id: "c2", firstName: "", lastName: "", name: "Lina Fit" }, program, { enrolled: false });
    expect(mocks.notify.mock.calls[0][2].coachName).toBe("Lina Fit");
  });

  it("tells the coach the member's answer, and marks the member's invitation read", async () => {
    const invitation = { coachId: "c1", program };
    await notifyInvitationAnswered(member, "accepted", invitation);
    expect(mocks.notify).toHaveBeenLastCalledWith(
      "c1",
      "program_accepted",
      { memberName: "Amina", programTitle: "Force 3 jours", programSlug: "force-3-jours" },
      { actorId: "u1", programId: "p1" },
    );
    expect(mocks.markNotificationsReadAbout).toHaveBeenLastCalledWith("u1", { kinds: ["program_invited"], programId: "p1" });

    await notifyInvitationAnswered(member, "declined", invitation);
    expect(mocks.notify).toHaveBeenLastCalledWith("c1", "program_declined", expect.objectContaining({ memberName: "Amina" }), {
      actorId: "u1",
      programId: "p1",
    });
    expect(mocks.markNotificationsReadAbout).toHaveBeenCalledTimes(2);
  });

  it("falls back to the e-mail for a member without a name", async () => {
    await notifyInvitationAnswered({ id: "u2", firstName: "", lastName: "", name: "", email: "x@y.z" }, "accepted", { coachId: "c1", program });
    expect(mocks.notify.mock.calls[0][2].memberName).toBe("x@y.z");
  });

  it("tells every admin of a report, with the reason, about the member, the coach and the program", async () => {
    const reported = { ...program, coach: { id: "c1", email: "karim@example.com", name: "Karim Benali" } };
    await expect(notifyProgramReported(member, reported, "  Propos insultants\nDeux fois  ")).resolves.toBe(2);
    expect(mocks.notifyAdmins).toHaveBeenCalledWith(
      "program_reported",
      { memberName: "Amina", programTitle: "Force 3 jours", coachName: "Karim Benali", coachId: "c1", reason: "Propos insultants\nDeux fois" },
      { actorId: "u1", subjectId: "c1", programId: "p1" },
    );

    await notifyProgramReported(member, reported, "   ");
    expect(mocks.notifyAdmins.mock.calls[1][1].reason).toBeUndefined();
  });

  it("tells every admin of a block, about the member and the coach", async () => {
    await expect(notifyCoachBlocked(member, { id: "c1", name: "Karim Benali" })).resolves.toBe(2);
    expect(mocks.notifyAdmins).toHaveBeenCalledWith(
      "coach_blocked",
      { memberName: "Amina", coachName: "Karim Benali", coachId: "c1" },
      { actorId: "u1", subjectId: "c1" },
    );
  });

  it("tells the admins of 10 blocks an hour per member at most (block and unblock in a loop)", async () => {
    const looper = { id: "loop-member", name: "loop" };
    for (let index = 0; index < 10; index++) coachBlockedNoticeLimiter.take(looper.id);
    await expect(notifyCoachBlocked(looper, { id: "c9", name: "X" })).resolves.toBe(0);
    expect(mocks.notifyAdmins).not.toHaveBeenCalled();
  });

  it("takes a withdrawn invitation out of the member's bell, found by its e-mail address", async () => {
    mocks.userFindFirst.mockResolvedValue({ id: "u1" });
    await notifyInvitationWithdrawn({ email: "amina@example.com", programId: "p1", coachId: "c1" });
    expect(mocks.userFindFirst.mock.calls[0][0].where).toEqual({ email: { equals: "amina@example.com", mode: "insensitive" } });
    expect(mocks.removeNotificationsFrom).toHaveBeenCalledWith("u1", { kinds: ["program_invited"], actorId: "c1", programId: "p1" });

    // No account with that address: nothing to clear, and never a throw
    mocks.userFindFirst.mockResolvedValueOnce(null);
    await notifyInvitationWithdrawn({ email: "nobody@example.com", programId: "p1", coachId: "c1" });
    mocks.userFindFirst.mockRejectedValueOnce(new Error("database down"));
    await expect(notifyInvitationWithdrawn({ email: "a@b.c", programId: "p1", coachId: "c1" })).resolves.toBeUndefined();
    expect(mocks.removeNotificationsFrom).toHaveBeenCalledTimes(1);
  });

  it("takes what a blocked coach sent out of the member's bell", async () => {
    await clearBlockedCoachNotifications("u1", "c1");
    expect(mocks.removeNotificationsFrom).toHaveBeenCalledWith("u1", { kinds: ["program_invited", "program_added"], actorId: "c1" });
  });
});
