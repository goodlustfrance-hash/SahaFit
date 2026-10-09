import { beforeEach, describe, expect, it, vi } from "vitest";

import { markNotificationsRead, markNotificationsReadAbout, notify, notifyAdmins, removeNotificationsFrom } from "./notify.server";

const mocks = vi.hoisted(() => ({
  prisma: {
    notification: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      createMany: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    user: { findMany: vi.fn() },
  },
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));

const { notification, user } = mocks.prisma;
const INVITED = { coachName: " Karim  B ", programTitle: "Force 4 semaines", programSlug: "force-4" };

beforeEach(() => {
  for (const fn of [...Object.values(notification), ...Object.values(user)]) fn.mockReset();
  notification.findFirst.mockResolvedValue(null);
  notification.findMany.mockResolvedValue([]);
  notification.create.mockResolvedValue({});
  notification.update.mockResolvedValue({});
  notification.createMany.mockResolvedValue({ count: 0 });
  notification.updateMany.mockResolvedValue({ count: 0 });
  notification.deleteMany.mockResolvedValue({ count: 0 });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("notify", () => {
  it("writes the cleaned snapshot for the recipient with its references", async () => {
    expect(await notify("member-1", "program_invited", INVITED, { actorId: "coach-1", programId: "p1" })).toBe(true);
    expect(notification.create).toHaveBeenCalledWith({
      data: {
        userId: "member-1",
        kind: "program_invited",
        data: { coachName: "Karim B", programTitle: "Force 4 semaines", programSlug: "force-4" },
        actorId: "coach-1",
        subjectId: null,
        programId: "p1",
      },
    });
  });

  it("brings an unread one from the same person about the same program back to the top instead of a second", async () => {
    notification.findFirst.mockResolvedValue({ id: "n1" });
    expect(await notify("member-1", "program_invited", INVITED, { actorId: "coach-1", programId: "p1" })).toBe(true);
    expect(notification.findFirst.mock.calls[0][0].where).toEqual({
      userId: "member-1",
      kind: "program_invited",
      actorId: "coach-1",
      subjectId: null,
      programId: "p1",
      readAt: null,
    });
    expect(notification.update).toHaveBeenCalledWith({
      where: { id: "n1" },
      data: { data: expect.objectContaining({ coachName: "Karim B" }), createdAt: expect.any(Date) },
    });
    expect(notification.create).not.toHaveBeenCalled();
  });

  it("tells nobody about what they did themselves", async () => {
    expect(await notify("coach-1", "program_invited", INVITED, { actorId: "coach-1" })).toBe(false);
    expect(notification.create).not.toHaveBeenCalled();
  });

  it("never throws into the caller: bad data or a database error are logged", async () => {
    expect(await notify("member-1", "program_invited", { coachName: "Karim" } as never)).toBe(false);
    notification.create.mockRejectedValue(new Error("database down"));
    await expect(notify("member-1", "program_added", INVITED)).resolves.toBe(false);
    expect(console.error).toHaveBeenCalled();
  });
});

describe("notifyAdmins", () => {
  const REPORT = { memberName: "Lina", programTitle: "Force", coachName: "Karim", coachId: "coach-1", reason: "Propos insultants" };

  it("tells every admin but the one who caused it, each with their own notification tied to the people it names", async () => {
    user.findMany.mockResolvedValue([{ id: "admin-1" }, { id: "admin-2" }]);
    expect(await notifyAdmins("program_reported", REPORT, { actorId: "member-1", subjectId: "coach-1", programId: "p1" })).toBe(2);
    expect(user.findMany.mock.calls[0][0].where).toEqual({ role: "admin", id: { notIn: ["member-1", "coach-1"] } });
    // Each report is its own, with its reason: never merged
    expect(notification.findMany).not.toHaveBeenCalled();
    const refs = { actorId: "member-1", subjectId: "coach-1", programId: "p1" };
    expect(notification.createMany).toHaveBeenCalledWith({
      data: [
        { userId: "admin-1", kind: "program_reported", data: REPORT, ...refs },
        { userId: "admin-2", kind: "program_reported", data: REPORT, ...refs },
      ],
    });
  });

  it("never tells the coach it is about, should the coach be an admin too (a report, a block)", async () => {
    user.findMany.mockResolvedValue([{ id: "admin-2" }]);
    await notifyAdmins("program_reported", REPORT, { actorId: "member-1", subjectId: "admin-coach", programId: "p1" });
    await notifyAdmins(
      "coach_blocked",
      { memberName: "Lina", coachName: "Karim", coachId: "admin-coach" },
      { actorId: "member-1", subjectId: "admin-coach" },
    );
    for (const [query] of user.findMany.mock.calls) expect(query.where.id.notIn).toEqual(["member-1", "admin-coach"]);
    expect(notification.createMany.mock.calls.flatMap(([query]) => query.data.map((row: { userId: string }) => row.userId))).toEqual([
      "admin-2",
      "admin-2",
    ]);
  });

  it("brings an unread block of the same member and coach back to the top instead of a second one (block, unblock, block)", async () => {
    const BLOCK = { memberName: "Lina", coachName: "Karim", coachId: "coach-1" };
    const refs = { actorId: "member-1", subjectId: "coach-1" };
    user.findMany.mockResolvedValue([{ id: "admin-1" }, { id: "admin-2" }]);
    // admin-1 has not read the first one yet; admin-2 has
    notification.findMany.mockResolvedValue([{ id: "n1", userId: "admin-1" }]);
    expect(await notifyAdmins("coach_blocked", BLOCK, refs)).toBe(2);
    expect(notification.findMany.mock.calls[0][0].where).toEqual({
      userId: { in: ["admin-1", "admin-2"] },
      kind: "coach_blocked",
      actorId: "member-1",
      subjectId: "coach-1",
      programId: null,
      readAt: null,
    });
    expect(notification.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["n1"] } },
      data: { data: BLOCK, createdAt: expect.any(Date) },
    });
    expect(notification.createMany).toHaveBeenCalledWith({
      data: [{ userId: "admin-2", kind: "coach_blocked", data: BLOCK, ...refs, programId: null }],
    });

    // Nobody left to write a new one for
    notification.createMany.mockClear();
    notification.findMany.mockResolvedValue([
      { id: "n1", userId: "admin-1" },
      { id: "n2", userId: "admin-2" },
    ]);
    await notifyAdmins("coach_blocked", BLOCK, refs);
    expect(notification.createMany).not.toHaveBeenCalled();
  });

  it("writes nothing without admins, and never throws", async () => {
    user.findMany.mockResolvedValue([]);
    expect(await notifyAdmins("coach_blocked", { memberName: "Lina", coachName: "Karim", coachId: "c1" })).toBe(0);
    expect(notification.createMany).not.toHaveBeenCalled();
    user.findMany.mockRejectedValue(new Error("database down"));
    await expect(notifyAdmins("coach_blocked", { memberName: "Lina", coachName: "Karim", coachId: "c1" })).resolves.toBe(0);
  });
});

describe("marking notifications read", () => {
  it("marks all, or only the given ids, of the account's unread ones", async () => {
    const now = new Date("2026-10-09T10:00:00Z");
    await markNotificationsRead("member-1", "all", now);
    expect(notification.updateMany).toHaveBeenLastCalledWith({ where: { userId: "member-1", readAt: null }, data: { readAt: now } });
    await markNotificationsRead("member-1", ["n1", "n2"], now);
    expect(notification.updateMany).toHaveBeenLastCalledWith({
      where: { userId: "member-1", readAt: null, id: { in: ["n1", "n2"] } },
      data: { readAt: now },
    });
    notification.updateMany.mockClear();
    expect(await markNotificationsRead("member-1", [], now)).toBe(0);
    expect(notification.updateMany).not.toHaveBeenCalled();
  });

  it("marks read what was answered elsewhere, without throwing", async () => {
    await markNotificationsReadAbout("member-1", { kinds: ["program_invited"], programId: "p1" });
    expect(notification.updateMany.mock.calls[0][0].where).toEqual({
      userId: "member-1",
      readAt: null,
      kind: { in: ["program_invited"] },
      programId: "p1",
    });
    notification.updateMany.mockRejectedValue(new Error("database down"));
    await expect(markNotificationsReadAbout("member-1", { kinds: ["program_invited"], programId: "p1" })).resolves.toBeUndefined();
  });
});

describe("removing notifications taken back", () => {
  it("removes the account's notifications of these kinds from that person, about one program or all", async () => {
    await removeNotificationsFrom("member-1", { kinds: ["program_invited"], actorId: "coach-1", programId: "p1" });
    expect(notification.deleteMany).toHaveBeenLastCalledWith({
      where: { userId: "member-1", kind: { in: ["program_invited"] }, actorId: "coach-1", programId: "p1" },
    });
    await removeNotificationsFrom("member-1", { kinds: ["program_invited", "program_added"], actorId: "coach-1" });
    expect(notification.deleteMany).toHaveBeenLastCalledWith({
      where: { userId: "member-1", kind: { in: ["program_invited", "program_added"] }, actorId: "coach-1" },
    });
  });

  it("never throws", async () => {
    notification.deleteMany.mockRejectedValue(new Error("database down"));
    await expect(removeNotificationsFrom("member-1", { kinds: ["program_invited"], actorId: "coach-1" })).resolves.toBeUndefined();
  });
});
