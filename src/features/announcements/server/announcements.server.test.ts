import { beforeEach, describe, expect, it, vi } from "vitest";

import { announcementInputSchema } from "../model/announcement";
import {
  AnnouncementError,
  deleteAnnouncement,
  publishAnnouncement,
  saveAnnouncement,
  unpublishAnnouncement,
} from "./announcements.server";

const mocks = vi.hoisted(() => ({
  prisma: {
    announcement: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), count: vi.fn(), deleteMany: vi.fn() },
  },
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));

const { announcement } = mocks.prisma;
const NOW = new Date("2026-10-09T10:00:00Z");
const FR = { title: "Portes ouvertes", body: "Viens tester la salle." };

const stored = (overrides: Record<string, unknown> = {}) => ({
  id: "ann-1",
  kind: "news",
  status: "draft",
  content: { fr: FR },
  linkUrl: null,
  imageUrl: null,
  eventAt: null,
  eventPlace: null,
  publishedAt: null,
  pushRequestedAt: null,
  pushSentCount: 0,
  pushSentAt: null,
  emailRequestedAt: null,
  emailSentCount: 0,
  emailFailedCount: 0,
  emailSentAt: null,
  createdAt: NOW,
  updatedAt: NOW,
  author: { firstName: "Sam", lastName: "Admin", name: "sam", email: "sam@example.test" },
  ...overrides,
});

beforeEach(() => {
  for (const fn of Object.values(announcement)) fn.mockReset();
  announcement.create.mockImplementation(async ({ data }) => stored(data));
  announcement.update.mockImplementation(async ({ data }) => stored(data));
  announcement.count.mockResolvedValue(1);
});

describe("saveAnnouncement", () => {
  it("creates a draft written by the admin, ready for the page", async () => {
    const saved = await saveAnnouncement(
      "admin-1",
      announcementInputSchema.parse({ kind: "news", content: { fr: FR }, linkUrl: "/fr/decouvrir" }),
    );
    expect(announcement.create.mock.calls[0][0].data).toMatchObject({
      kind: "news",
      content: { fr: FR },
      linkUrl: "/fr/decouvrir",
      authorId: "admin-1",
    });
    expect(saved).toMatchObject({ status: "draft", author: "Sam Admin", content: { fr: FR }, push: { requestedAt: null, sent: 0 } });
  });

  it("drops the date and place when it is not an event", async () => {
    await saveAnnouncement(
      "admin-1",
      announcementInputSchema.parse({
        id: "ann-1",
        kind: "feature",
        content: { fr: FR },
        eventAt: "2026-11-02T18:30:00Z",
        eventPlace: "Salle",
      }),
    );
    expect(announcement.update.mock.calls[0][0]).toMatchObject({ where: { id: "ann-1" }, data: { eventAt: null, eventPlace: null } });
  });

  it("refuses to save an announcement that no longer exists", async () => {
    announcement.count.mockResolvedValue(0);
    await expect(
      saveAnnouncement("admin-1", announcementInputSchema.parse({ id: "gone", kind: "news", content: { fr: FR } })),
    ).rejects.toThrow("Annonce introuvable.");
  });
});

describe("publishAnnouncement", () => {
  it("publishes with the sendings asked, dated now", async () => {
    announcement.findUnique.mockResolvedValue(stored());
    await publishAnnouncement("ann-1", { push: true, email: false }, NOW);
    expect(announcement.update.mock.calls[0][0].data).toEqual({
      status: "published",
      publishedAt: NOW,
      pushRequestedAt: NOW,
      emailRequestedAt: null,
    });
  });

  it("keeps the first publication and a sending once asked, so publishing again never sends twice", async () => {
    const first = new Date("2026-10-01T08:00:00Z");
    announcement.findUnique.mockResolvedValue(stored({ status: "unpublished", publishedAt: first, pushRequestedAt: first }));
    await publishAnnouncement("ann-1", { push: false, email: true }, NOW);
    expect(announcement.update.mock.calls[0][0].data).toEqual({
      status: "published",
      publishedAt: first,
      pushRequestedAt: first,
      emailRequestedAt: NOW,
    });
  });

  it("says in French what is missing", async () => {
    announcement.findUnique.mockResolvedValue(stored({ kind: "event", content: { fr: { title: "Soirée", body: "" } } }));
    const error = await publishAnnouncement("ann-1", { push: false, email: false }, NOW).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AnnouncementError);
    expect((error as Error).message).toBe(
      "Le texte en français est vide. Un événement demande une date et une heure. Un événement demande un lieu ou un lien.",
    );
    expect(announcement.update).not.toHaveBeenCalled();
  });
});

describe("unpublish and delete", () => {
  it("unpublishes a published one, accepts it twice, refuses a draft", async () => {
    announcement.updateMany.mockResolvedValue({ count: 1 });
    announcement.findUnique.mockResolvedValue(stored({ status: "unpublished" }));
    await expect(unpublishAnnouncement("ann-1")).resolves.toMatchObject({ status: "unpublished" });
    announcement.updateMany.mockResolvedValue({ count: 0 });
    await expect(unpublishAnnouncement("ann-1")).resolves.toMatchObject({ status: "unpublished" });
    announcement.findUnique.mockResolvedValue(stored({ status: "draft" }));
    await expect(unpublishAnnouncement("ann-1")).rejects.toThrow("Cette annonce n'est pas publiée.");
  });

  it("deletes, or says it is not there", async () => {
    announcement.deleteMany.mockResolvedValue({ count: 1 });
    await expect(deleteAnnouncement("ann-1")).resolves.toBeUndefined();
    announcement.deleteMany.mockResolvedValue({ count: 0 });
    await expect(deleteAnnouncement("ann-1")).rejects.toThrow("Annonce introuvable.");
  });
});
