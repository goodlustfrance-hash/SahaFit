import { READ_IDS_LIMIT } from "./bell-view";

import type { FeedIds } from "./bell-view";

/**
 * The read marks the bell could not send (offline, server down), kept on this device per account and sent again at
 * the next answer of the server. Only ids: once sent late, "everything read" would also take what came in meanwhile
 * and was never shown.
 */

type ReadStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const pendingReadsKey = (userId: string) => `sahafit.bell-read.${userId}`;

export const NO_PENDING_READS: FeedIds = { notificationIds: [], announcementIds: [] };

const isId = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 64;

const ids = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.filter(isId))].slice(-READ_IDS_LIMIT) : []);

/** What was stored, or nothing when it is missing or damaged (another version of the app, a hand edit). */
export function parsePendingReads(raw: string | null): FeedIds {
  if (!raw) return NO_PENDING_READS;
  try {
    const value = JSON.parse(raw) as { notificationIds?: unknown; announcementIds?: unknown } | null;
    if (!value || typeof value !== "object") return NO_PENDING_READS;
    return { notificationIds: ids(value.notificationIds), announcementIds: ids(value.announcementIds) };
  } catch {
    return NO_PENDING_READS;
  }
}

/** The browser's storage, or null where it is blocked (private mode, the iOS app with storage off). */
export function browserStorage(): ReadStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadPendingReads(storage: ReadStorage | null, userId: string): FeedIds {
  try {
    return parsePendingReads(storage?.getItem(pendingReadsKey(userId)) ?? null);
  } catch {
    return NO_PENDING_READS;
  }
}

/** Saves the marks still to send (removes the entry when there are none). Storage errors are ignored. */
export function savePendingReads(storage: ReadStorage | null, userId: string, pending: FeedIds): void {
  try {
    if (pending.notificationIds.length === 0 && pending.announcementIds.length === 0) storage?.removeItem(pendingReadsKey(userId));
    else storage?.setItem(pendingReadsKey(userId), JSON.stringify(pending));
  } catch {
    // Storage full or blocked: the marks are sent from memory while the page stays open
  }
}
