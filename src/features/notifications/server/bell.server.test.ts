import { beforeEach, describe, expect, it, vi } from "vitest";

import { bellFeed, markAnnouncementsRead, markBellRead } from "./bell.server";

const mocks = vi.hoisted(() => ({
  prisma: {
    notification: { findMany: vi.fn(), count: vi.fn(), updateMany: vi.fn() },
    program: { findMany: vi.fn() },
    announcement: { findMany: vi.fn() },
    user: { findUnique: vi.fn() },
    announcementReadState: { findUnique: vi.fn(), upsert: vi.fn() },
  },
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));

const { notification, program, announcement, user, announcementReadState } = mocks.prisma;
const NOW = new Date("2026-10-09T12:00:00Z");

const announcementRow = (id: string, publishedAt: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind: "feature",
  content: { fr: { title: `Titre ${id}`, body: "Texte" }, en: { title: `Title ${id}`, body: "Text" } },
  linkUrl: null,
  imageUrl: null,
  eventAt: null,
  eventPlace: null,
  publishedAt: new Date(publishedAt),
  ...extra,
});

beforeEach(() => {
  for (const model of Object.values(mocks.prisma)) for (const fn of Object.values(model)) fn.mockReset();
  notification.findMany.mockResolvedValue([]);
  notification.count.mockResolvedValue(0);
  notification.updateMany.mockResolvedValue({ count: 0 });
  program.findMany.mockResolvedValue([]);
  announcement.findMany.mockResolvedValue([]);
  user.findUnique.mockResolvedValue({ createdAt: new Date("2026-01-01T00:00:00Z"), announcementReadState: null });
  announcementReadState.upsert.mockResolvedValue({});
});

describe("bellFeed", () => {
  it("lists the notifications with their link and read mark, leaving out a row of an unknown shape", async () => {
    notification.findMany.mockResolvedValue([
      {
        id: "n1",
        kind: "program_accepted",
        data: { memberName: "Lina", programTitle: "Force", programSlug: "force-4" },
        readAt: null,
        createdAt: new Date("2026-10-08T10:00:00Z"),
      },
      { id: "n2", kind: "program_invited", data: { coachName: "Karim" }, readAt: null, createdAt: NOW },
      {
        id: "n3",
        kind: "coach_blocked",
        data: { memberName: "Lina", coachName: "Karim", coachId: "c1" },
        readAt: new Date("2026-10-08T11:00:00Z"),
        createdAt: new Date("2026-10-08T09:00:00Z"),
      },
    ]);
    notification.count.mockResolvedValue(2);
    const feed = await bellFeed("member-1", "fr", NOW);
    expect(feed.notifications).toEqual([
      {
        id: "n1",
        kind: "program_accepted",
        data: { memberName: "Lina", programTitle: "Force", programSlug: "force-4" },
        href: "/programs/force-4",
        read: false,
        createdAt: "2026-10-08T10:00:00.000Z",
      },
      expect.objectContaining({ id: "n3", href: "/admin/users/c1", read: true }),
    ]);
    expect(notification.findMany.mock.calls[0][0]).toMatchObject({
      where: { userId: "member-1" },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    expect(feed.unread).toBe(2);
  });

  it("leaves out a banned coach's invitations and new programs, in the list and in the unread count", async () => {
    const invited = (id: string, programSlug: string, readAt: Date | null) => ({
      id,
      kind: "program_invited",
      data: { coachName: "Karim", programTitle: "Force", programSlug },
      readAt,
      createdAt: NOW,
    });
    notification.findMany.mockResolvedValue([
      invited("n1", "force-4", null),
      { ...invited("n2", "cardio-2", null), kind: "program_added" },
      invited("n3", "souplesse-1", new Date("2026-10-08T11:00:00Z")),
    ]);
    notification.count.mockResolvedValue(2);
    program.findMany.mockResolvedValue([{ slug: "cardio-2" }, { slug: "souplesse-1" }]);
    const feed = await bellFeed("member-1", "fr", NOW);
    expect(feed.notifications.map((item) => item.id)).toEqual(["n1"]);
    expect(feed.unread).toBe(1);
    const query = program.findMany.mock.calls[0][0];
    expect(query.where.slug).toEqual({ in: ["force-4", "cardio-2", "souplesse-1"] });
    expect(query.where.NOT).toEqual({ OR: [{ ownerId: null }, { owner: { is: expect.any(Object) } }] });
  });

  it("does not look up programs when no notification comes from a coach", async () => {
    await bellFeed("member-1", "fr", NOW);
    expect(program.findMany).not.toHaveBeenCalled();
  });

  it("keeps the reports and blocks for accounts that are admins now, in the list and in the unread count", async () => {
    await bellFeed("former-admin", "fr", NOW);
    const adminOnly = { OR: [{ kind: { notIn: ["program_reported", "coach_blocked"] } }, { user: { role: "admin" } }] };
    expect(notification.findMany.mock.calls[0][0].where).toEqual({ userId: "former-admin", ...adminOnly });
    expect(notification.count.mock.calls[0][0].where).toEqual({ userId: "former-admin", ...adminOnly, readAt: null });
  });

  it("gives the published announcements in the reader's language with their read marks, and counts the unread ones", async () => {
    announcement.findMany.mockResolvedValue([
      announcementRow("a3", "2026-10-09T08:00:00Z", { linkUrl: "javascript:alert(1)", imageUrl: "https://cdn.test/a.png" }),
      announcementRow("a2", "2026-10-07T08:00:00Z", {
        kind: "event",
        eventAt: new Date("2026-11-02T18:30:00Z"),
        eventPlace: "Salle Atlas",
      }),
      announcementRow("a1", "2026-10-01T08:00:00Z"),
    ]);
    user.findUnique.mockResolvedValue({
      createdAt: new Date("2026-01-01T00:00:00Z"),
      announcementReadState: { readAt: new Date("2026-10-05T00:00:00Z"), readIds: ["a2"] },
    });
    const feed = await bellFeed("member-1", "en", NOW);
    expect(announcement.findMany.mock.calls[0][0].where).toEqual({ status: "published", publishedAt: { lte: NOW } });
    expect(feed.announcements.map(({ id, title, lang, read }) => ({ id, title, lang, read }))).toEqual([
      { id: "a3", title: "Title a3", lang: "en", read: false },
      { id: "a2", title: "Title a2", lang: "en", read: true },
      { id: "a1", title: "Title a1", lang: "en", read: true },
    ]);
    expect(feed.announcements[0]).toMatchObject({ linkUrl: null, imageUrl: "https://cdn.test/a.png", eventAt: null });
    expect(feed.announcements[1]).toMatchObject({ eventAt: "2026-11-02T18:30:00.000Z", eventPlace: "Salle Atlas" });
    expect(feed.unread).toBe(1);
  });

  it("falls back to French for a language not translated", async () => {
    announcement.findMany.mockResolvedValue([announcementRow("a1", "2026-10-09T08:00:00Z")]);
    const [item] = (await bellFeed("member-1", "ar", NOW)).announcements;
    expect(item).toMatchObject({ title: "Titre a1", body: "Texte", lang: "fr" });
  });
});

describe("markAnnouncementsRead", () => {
  it("records the time the bell was opened and forgets the ones opened one by one", async () => {
    await markAnnouncementsRead("member-1", "all", NOW);
    expect(announcementReadState.upsert).toHaveBeenCalledWith({
      where: { userId: "member-1" },
      create: { userId: "member-1", readAt: NOW, readIds: [] },
      update: { readAt: NOW, readIds: [] },
    });
  });

  it("adds the published ones opened to those already opened", async () => {
    announcement.findMany.mockResolvedValue([{ id: "a3" }]);
    announcementReadState.findUnique.mockResolvedValue({ readIds: ["a2"] });
    await markAnnouncementsRead("member-1", ["a3", "draft-1"], NOW);
    expect(announcement.findMany.mock.calls[0][0].where).toEqual({ id: { in: ["a3", "draft-1"] }, status: "published" });
    expect(announcementReadState.upsert).toHaveBeenCalledWith({
      where: { userId: "member-1" },
      create: { userId: "member-1", readIds: ["a2", "a3"] },
      update: { readIds: ["a2", "a3"] },
    });
  });

  it("records nothing for ids that are not published announcements", async () => {
    announcement.findMany.mockResolvedValue([]);
    await markAnnouncementsRead("member-1", ["nope"], NOW);
    expect(announcementReadState.upsert).not.toHaveBeenCalled();
  });
});

describe("markBellRead", () => {
  it("marks everything when the bell is opened", async () => {
    await markBellRead("member-1", { all: true }, NOW);
    expect(notification.updateMany).toHaveBeenCalledWith({ where: { userId: "member-1", readAt: null }, data: { readAt: NOW } });
    expect(announcementReadState.upsert).toHaveBeenCalled();
  });

  it("marks only the items opened", async () => {
    announcement.findMany.mockResolvedValue([]);
    await markBellRead("member-1", { notificationIds: ["n1"] }, NOW);
    expect(notification.updateMany).toHaveBeenCalledWith({
      where: { userId: "member-1", readAt: null, id: { in: ["n1"] } },
      data: { readAt: NOW },
    });
    expect(announcement.findMany).not.toHaveBeenCalled();
  });
});
