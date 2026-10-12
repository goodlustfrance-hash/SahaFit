/**
 * Server side of the admin media storage (Vercel Blob). Server only: it reads the read-write token, which must never
 * reach the browser (the browser uploads with short-lived tokens from app/api/admin/upload/route.ts).
 */
import { list } from "@vercel/blob";

import { displayNameOf, folderOf, isReservedPathname, mediaKindOf } from "../model/upload-rules";

import type { MediaFolder, MediaKind } from "../model/upload-rules";

import { env } from "@/env";

/** Read-write token of the store, or null when it is not set up (the site keeps working, uploads are just off). */
export function mediaStorageToken(): string | null {
  const token = env.BLOB_READ_WRITE_TOKEN?.trim();
  return token ? token : null;
}

export function isMediaStorageConfigured(): boolean {
  return mediaStorageToken() !== null;
}

export interface StoredMedia {
  url: string;
  pathname: string;
  name: string;
  folder: MediaFolder | null;
  kind: MediaKind | null;
  size: number;
  /** ISO date, so it crosses to client components as-is. */
  uploadedAt: string;
}

const PAGE_SIZE = 1000;
// list() is sorted by pathname, so every page is read to sort by date; the cap only guards against a runaway store
const MAX_PAGES = 5;

/**
 * Every file of the store, newest first, but the Android app's (android/: its APKs and latest.json, never offered for
 * deletion). `truncated` when the store holds more than MAX_PAGES pages.
 */
export async function listStoredMedia(): Promise<{ items: StoredMedia[]; truncated: boolean }> {
  const token = mediaStorageToken();
  if (!token) return { items: [], truncated: false };

  const items: StoredMedia[] = [];
  let cursor: string | undefined;
  let pages = 0;
  let hasMore = false;
  do {
    const page = await list({ token, cursor, limit: PAGE_SIZE });
    for (const blob of page.blobs) {
      if (isReservedPathname(blob.pathname)) continue;
      items.push({
        url: blob.url,
        pathname: blob.pathname,
        name: displayNameOf(blob.pathname),
        folder: folderOf(blob.pathname),
        kind: mediaKindOf(blob.pathname),
        size: blob.size,
        uploadedAt: new Date(blob.uploadedAt).toISOString(),
      });
    }
    hasMore = page.hasMore;
    cursor = page.cursor;
    pages++;
  } while (hasMore && cursor && pages < MAX_PAGES);

  items.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  return { items, truncated: hasMore };
}
