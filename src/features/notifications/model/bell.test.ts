import { describe, expect, it } from "vitest";

import { isAnnouncementRead, markReadSchema, mergeReadIds, NEW_MEMBER_UNREAD_DAYS, READ_IDS_MAX } from "./bell";

const DAY = 24 * 60 * 60 * 1000;
const at = (iso: string) => new Date(iso);

describe("isAnnouncementRead", () => {
  const createdAt = at("2026-10-01T00:00:00Z");

  it("is read when published before the bell was last opened, or opened on its own since", () => {
    const marks = { readAt: at("2026-10-05T12:00:00Z"), readIds: ["a2"] };
    expect(isAnnouncementRead({ id: "a1", publishedAt: at("2026-10-05T11:00:00Z") }, marks, createdAt)).toBe(true);
    expect(isAnnouncementRead({ id: "a3", publishedAt: at("2026-10-06T08:00:00Z") }, marks, createdAt)).toBe(false);
    expect(isAnnouncementRead({ id: "a2", publishedAt: at("2026-10-06T08:00:00Z") }, marks, createdAt)).toBe(true);
  });

  it("shows a new member the news of the month before their sign-up as new, not the older ones", () => {
    const recent = new Date(createdAt.getTime() - (NEW_MEMBER_UNREAD_DAYS - 1) * DAY);
    const old = new Date(createdAt.getTime() - (NEW_MEMBER_UNREAD_DAYS + 1) * DAY);
    expect(isAnnouncementRead({ id: "a1", publishedAt: recent }, null, createdAt)).toBe(false);
    expect(isAnnouncementRead({ id: "a1", publishedAt: old }, null, createdAt)).toBe(true);
    // Opened one by one before ever opening the whole bell
    expect(isAnnouncementRead({ id: "a1", publishedAt: recent }, { readAt: null, readIds: ["a1"] }, createdAt)).toBe(true);
  });
});

describe("mergeReadIds", () => {
  it("adds the new ids at the end, without repeats", () => {
    expect(mergeReadIds(["a", "b"], ["b", "c", "c"])).toEqual(["a", "b", "c"]);
  });

  it("keeps the latest ones only", () => {
    const current = Array.from({ length: READ_IDS_MAX }, (_, index) => `old-${index}`);
    const merged = mergeReadIds(current, ["new"]);
    expect(merged).toHaveLength(READ_IDS_MAX);
    expect(merged[0]).toBe("old-1");
    expect(merged.at(-1)).toBe("new");
  });
});

describe("markReadSchema", () => {
  it("takes all, or some ids", () => {
    expect(markReadSchema.safeParse({ all: true }).success).toBe(true);
    expect(markReadSchema.safeParse({ notificationIds: ["n1"] }).success).toBe(true);
    expect(markReadSchema.safeParse({ announcementIds: ["a1"], notificationIds: [] }).success).toBe(true);
  });

  it("refuses an empty request or too many ids", () => {
    expect(markReadSchema.safeParse({}).success).toBe(false);
    expect(markReadSchema.safeParse({ all: false, notificationIds: [] }).success).toBe(false);
    expect(markReadSchema.safeParse({ notificationIds: Array.from({ length: 101 }, (_, index) => `n${index}`) }).success).toBe(false);
    expect(markReadSchema.safeParse(null).success).toBe(false);
  });
});
