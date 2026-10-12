import { describe, expect, it } from "vitest";

import { NOTIFICATION_KINDS } from "../model/notification-kinds";
import {
  announcementLink,
  badgeText,
  bellBadgeCount,
  formatEventDate,
  isLongAnnouncementBody,
  mergeFeedIds,
  NO_LOCAL_READS,
  NOTIFICATION_TEXT_PLACEHOLDERS,
  notificationDetail,
  notificationTextParams,
  READ_IDS_LIMIT,
  unreadFeedIds,
  wantsBellOpen,
  withLocalReads,
  withoutBellParam,
} from "./bell-view";

import type { BellAnnouncement, BellFeed, BellNotification } from "../model/bell";

const notification = (id: string, read: boolean, createdAt = "2026-10-09T10:00:00.000Z"): BellNotification => ({
  id,
  kind: "program_invited",
  data: { coachName: "Karim", programTitle: "Full body", programSlug: "full-body" },
  href: "/programs/full-body",
  read,
  createdAt,
});

const announcement = (id: string, read: boolean): BellAnnouncement => ({
  id,
  kind: "feature",
  title: "Le Pilates arrive",
  body: "36 mouvements",
  lang: "fr",
  linkUrl: null,
  imageUrl: null,
  eventAt: null,
  eventPlace: null,
  publishedAt: "2026-10-08T08:00:00.000Z",
  read,
});

/** Every kind with the data the server sends for it */
const SAMPLES: BellNotification[] = [
  { ...notification("1", false), kind: "program_invited", data: { coachName: "Karim", programTitle: "Full body", programSlug: "fb" } },
  { ...notification("2", false), kind: "program_added", data: { coachName: "Karim", programTitle: "Full body", programSlug: "fb" } },
  { ...notification("3", false), kind: "program_accepted", data: { memberName: "Lina", programTitle: "Full body", programSlug: "fb" } },
  { ...notification("4", false), kind: "program_declined", data: { memberName: "Lina", programTitle: "Full body", programSlug: "fb" } },
  {
    ...notification("5", false),
    kind: "program_reported",
    data: { memberName: "Lina", programTitle: "Full body", coachName: "Karim", coachId: "c1", reason: "Dangereux\npour le dos" },
  },
  { ...notification("6", false), kind: "coach_blocked", data: { memberName: "Lina", coachName: "Karim", coachId: "c1" } },
];

describe("bellBadgeCount", () => {
  it("adds the unread notifications and announcements to the open alerts", () => {
    expect(bellBadgeCount({ unread: 3, open: 2 })).toBe(5);
    expect(bellBadgeCount({ unread: 0, open: 0 })).toBe(0);
    expect(bellBadgeCount(null)).toBe(0);
  });

  it("writes 9+ beyond nine", () => {
    expect(badgeText(9)).toBe("9");
    expect(badgeText(10)).toBe("9+");
  });
});

describe("withLocalReads", () => {
  const feed: BellFeed = {
    notifications: [notification("n1", false), notification("n2", true), notification("n3", false)],
    announcements: [announcement("a1", false), announcement("a2", true)],
    // 3 listed unread + 2 unread notifications beyond the listed ones
    unread: 5,
  };

  it("changes nothing without marks", () => {
    expect(withLocalReads(feed, NO_LOCAL_READS)).toBe(feed);
  });

  it("counts the items read on this device as read, and keeps the unread ones beyond the list", () => {
    const view = withLocalReads(feed, { notificationIds: ["n1"], announcementIds: ["a1"], all: false });
    expect(view.notifications.map((item) => item.read)).toEqual([true, true, false]);
    expect(view.announcements.map((item) => item.read)).toEqual([true, true]);
    expect(view.unread).toBe(3);
  });

  it("counts everything read after an opening of the bell, the unlisted notifications too", () => {
    const view = withLocalReads(feed, { ...unreadFeedIds(feed), all: true });
    expect(view.unread).toBe(0);
    expect(unreadFeedIds(view)).toEqual({ notificationIds: [], announcementIds: [] });
  });

  it("leaves unread what came in after the opening", () => {
    const later: BellFeed = { ...feed, notifications: [notification("n0", false), ...feed.notifications], unread: 6 };
    const view = withLocalReads(later, { ...unreadFeedIds(feed), all: true });
    expect(view.unread).toBe(1);
    expect(unreadFeedIds(view).notificationIds).toEqual(["n0"]);
  });

  it("gives the same view when applied twice", () => {
    const marks = { notificationIds: ["n1"], announcementIds: [], all: false };
    const once = withLocalReads(feed, marks);
    expect(withLocalReads(once, marks)).toEqual(once);
  });

  it("keeps the other fields of the answer (role, alerts)", () => {
    const response = { ...feed, role: "coach" as const, open: 4, href: "/coach/alerts", items: [] };
    expect(withLocalReads(response, { ...NO_LOCAL_READS, all: true })).toMatchObject({ role: "coach", open: 4, unread: 3 });
  });
});

describe("mergeFeedIds", () => {
  it("joins without repeats and keeps the latest ids a request can carry", () => {
    expect(mergeFeedIds({ notificationIds: ["a", "b"], announcementIds: [] }, { notificationIds: ["b", "c"], announcementIds: ["x"] })).toEqual({
      notificationIds: ["a", "b", "c"],
      announcementIds: ["x"],
    });
    const many = Array.from({ length: READ_IDS_LIMIT + 5 }, (_, index) => `id${index}`);
    const merged = mergeFeedIds({ notificationIds: many, announcementIds: [] }, { notificationIds: [], announcementIds: [] });
    expect(merged.notificationIds).toHaveLength(READ_IDS_LIMIT);
    expect(merged.notificationIds.at(-1)).toBe(`id${READ_IDS_LIMIT + 4}`);
  });
});

describe("notification texts", () => {
  it("gives every kind the names its sentence holds", () => {
    expect(SAMPLES.map((item) => item.kind).sort()).toEqual([...NOTIFICATION_KINDS].sort());
    for (const sample of SAMPLES) {
      expect({ kind: sample.kind, keys: Object.keys(notificationTextParams(sample)).sort() }).toEqual({
        kind: sample.kind,
        keys: [...NOTIFICATION_TEXT_PLACEHOLDERS[sample.kind]].sort(),
      });
    }
  });

  it("puts the names of the snapshot in the sentence", () => {
    expect(notificationTextParams(SAMPLES[0])).toEqual({ coach: "Karim", program: "Full body" });
    expect(notificationTextParams(SAMPLES[4])).toEqual({ member: "Lina", program: "Full body", coach: "Karim" });
    expect(notificationTextParams(SAMPLES[5])).toEqual({ member: "Lina", coach: "Karim" });
  });

  it("shows the member's reason of a report, and nothing for the other kinds", () => {
    expect(notificationDetail(SAMPLES[4])).toBe("Dangereux\npour le dos");
    const withoutReason = { ...SAMPLES[4], data: { ...(SAMPLES[4].data as object), reason: undefined } } as BellNotification;
    expect(notificationDetail(withoutReason)).toBeNull();
    expect(notificationDetail(SAMPLES[0])).toBeNull();
  });
});

describe("announcementLink", () => {
  it("opens a page of the site in place and an https address apart", () => {
    expect(announcementLink("/fr/pilates")).toEqual({ href: "/fr/pilates", external: false });
    expect(announcementLink("https://example.com/live")).toEqual({ href: "https://example.com/live", external: true });
  });

  it("drops anything else", () => {
    expect(announcementLink("javascript:alert(1)")).toBeNull();
    expect(announcementLink("http://example.com")).toBeNull();
    expect(announcementLink("//example.com")).toBeNull();
    expect(announcementLink(null)).toBeNull();
  });
});

describe("isLongAnnouncementBody", () => {
  it("folds long texts and texts of many lines only", () => {
    expect(isLongAnnouncementBody("Court.")).toBe(false);
    expect(isLongAnnouncementBody("x".repeat(221))).toBe(true);
    expect(isLongAnnouncementBody("a\nb\nc\nd\ne")).toBe(true);
  });
});

describe("formatEventDate", () => {
  it("writes the weekday and time, and the year only when it is not this one", () => {
    const now = new Date("2026-10-09T12:00:00Z");
    const thisYear = formatEventDate("2026-10-17T08:30:00Z", "en", now, "UTC");
    expect(thisYear).toContain("Saturday");
    expect(thisYear).toContain("October 17");
    expect(thisYear).toContain("08:30");
    expect(thisYear).not.toContain("2026");
    expect(formatEventDate("2027-01-09T08:30:00Z", "en", now, "UTC")).toContain("2027");
  });

  it("writes it in the reader's language", () => {
    expect(formatEventDate("2026-10-17T08:30:00Z", "fr", new Date("2026-10-09T12:00:00Z"), "Europe/Paris")).toMatch(/samedi 17 octobre.*10:30/);
  });

  it("names the time zone, as the e-mail does (it gives the time in Paris)", () => {
    const now = new Date("2026-10-09T12:00:00Z");
    expect(formatEventDate("2026-10-17T08:30:00Z", "fr", now, "Europe/Paris")).toMatch(/10:30.*UTC\+2/);
    // A zone whose offset never changes (Africa/Casablanca went from UTC+1 to UTC+0 on 2026-09-20, tzdata 2026c)
    expect(formatEventDate("2026-10-17T08:30:00Z", "en", now, "Asia/Tokyo")).toMatch(/05:30 PM.*GMT\+9/);
  });
});

describe("?bell=open", () => {
  it("is read from the address of a push notification", () => {
    expect(wantsBellOpen("?bell=open")).toBe(true);
    expect(wantsBellOpen("?x=1&bell=open")).toBe(true);
    expect(wantsBellOpen("?bell=closed")).toBe(false);
    expect(wantsBellOpen("")).toBe(false);
  });

  it("is taken out of the address, the rest kept", () => {
    expect(withoutBellParam("/fr", "?bell=open")).toBe("/fr");
    expect(withoutBellParam("/fr/programs", "?tab=mine&bell=open", "#top")).toBe("/fr/programs?tab=mine#top");
  });
});
