import { describe, expect, it } from "vitest";

import { READ_IDS_LIMIT } from "./bell-view";
import { loadPendingReads, NO_PENDING_READS, parsePendingReads, pendingReadsKey, savePendingReads } from "./bell-read.local";

/** A localStorage stand-in; `fail` makes every call throw, as a blocked storage does */
function memoryStorage(fail = false) {
  const values = new Map<string, string>();
  const guard = () => {
    if (fail) throw new Error("SecurityError");
  };
  return {
    values,
    getItem: (key: string) => (guard(), values.get(key) ?? null),
    setItem: (key: string, value: string) => (guard(), void values.set(key, value)),
    removeItem: (key: string) => (guard(), void values.delete(key)),
  };
}

describe("pending read marks", () => {
  it("are kept per account and read back", () => {
    const storage = memoryStorage();
    savePendingReads(storage, "u1", { notificationIds: ["n1"], announcementIds: ["a1"] });
    expect(loadPendingReads(storage, "u1")).toEqual({ notificationIds: ["n1"], announcementIds: ["a1"] });
    expect(loadPendingReads(storage, "u2")).toEqual(NO_PENDING_READS);
  });

  it("leave no entry once everything is sent", () => {
    const storage = memoryStorage();
    savePendingReads(storage, "u1", { notificationIds: ["n1"], announcementIds: [] });
    savePendingReads(storage, "u1", NO_PENDING_READS);
    expect(storage.values.has(pendingReadsKey("u1"))).toBe(false);
  });

  it("read nothing from a damaged entry", () => {
    expect(parsePendingReads("{not json")).toEqual(NO_PENDING_READS);
    expect(parsePendingReads("null")).toEqual(NO_PENDING_READS);
    expect(parsePendingReads("\"text\"")).toEqual(NO_PENDING_READS);
    expect(parsePendingReads(JSON.stringify({ notificationIds: [1, "", "n1", "n1", "x".repeat(65)], announcementIds: "a1" }))).toEqual({
      notificationIds: ["n1"],
      announcementIds: [],
    });
  });

  it("keep at most what one request can carry", () => {
    const many = Array.from({ length: READ_IDS_LIMIT + 10 }, (_, index) => `n${index}`);
    expect(parsePendingReads(JSON.stringify({ notificationIds: many, announcementIds: [] })).notificationIds).toHaveLength(READ_IDS_LIMIT);
  });

  it("never throw when the storage is blocked or missing", () => {
    const blocked = memoryStorage(true);
    expect(() => savePendingReads(blocked, "u1", { notificationIds: ["n1"], announcementIds: [] })).not.toThrow();
    expect(loadPendingReads(blocked, "u1")).toEqual(NO_PENDING_READS);
    expect(loadPendingReads(null, "u1")).toEqual(NO_PENDING_READS);
    expect(() => savePendingReads(null, "u1", NO_PENDING_READS)).not.toThrow();
  });
});
