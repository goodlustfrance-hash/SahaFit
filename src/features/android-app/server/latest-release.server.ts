/**
 * Server side of the Android release: reads android/latest.json from the Vercel Blob store. Server only: it uses the
 * store's read-write token (head() needs it to find the store's public address), which never reaches the browser.
 */
import { createHash } from "node:crypto";

import { unstable_cache } from "next/cache";
import { BlobNotFoundError, head } from "@vercel/blob";

import { LATEST_RELEASE_PATHNAME, parseLatestRelease } from "../model/latest-release";

import type { AndroidRelease } from "../model/latest-release";

import { env } from "@/env";

/** A new publication shows on the site within 5 minutes (plus the file's own 60 s CDN cache). */
export const LATEST_RELEASE_REVALIDATE_SECONDS = 300;

function blobToken(): string | null {
  const token = env.BLOB_READ_WRITE_TOKEN?.trim();
  return token ? token : null;
}

/** null when nothing is published yet or the file is not valid; throws on a network or store error (not cached). */
async function readLatestRelease(): Promise<AndroidRelease | null> {
  const token = blobToken();
  if (!token) return null;
  let url: string;
  try {
    url = (await head(LATEST_RELEASE_PATHNAME, { token })).url;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  }
  // Inside unstable_cache this fetch is never cached on its own: the whole read is
  const response = await fetch(url);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${LATEST_RELEASE_PATHNAME} answered ${response.status}`);
  // The body as text first: a connection cut while reading it throws (store unavailable), only a complete file that is
  // not a release counts as invalid
  const text = await response.text();
  let content: unknown = null;
  try {
    content = JSON.parse(text);
  } catch {
    // Not JSON: invalid, like any other file the publisher would not write
  }
  const release = parseLatestRelease(content);
  if (!release) console.error(`[android-app] ${LATEST_RELEASE_PATHNAME} is not a valid release: ignored`);
  return release;
}

/** One cache entry per store (another token, another store), without the token itself in the cache key. */
const storeFingerprint = () => createHash("sha256").update(blobToken() ?? "none").digest("hex").slice(0, 12);

/**
 * What the site knows of the Android release:
 * - published: android/latest.json holds a valid release;
 * - none: the Blob store is not set up (BLOB_READ_WRITE_TOKEN), nothing is published or the file is invalid (an answer:
 *   the page says "coming soon", /api/android/latest answers 404 and the app forgets any stored release);
 * - unavailable: the store or the network failed this time (not an answer: 503, never cached, the app keeps what it
 *   stored, a forced update included).
 */
export type LatestReleaseRead = { status: "published"; release: AndroidRelease } | { status: "none" } | { status: "unavailable" };

export async function getLatestAndroidRelease(): Promise<LatestReleaseRead> {
  if (!blobToken()) return { status: "none" };
  try {
    const release = await unstable_cache(readLatestRelease, ["android-latest-release", storeFingerprint()], {
      revalidate: LATEST_RELEASE_REVALIDATE_SECONDS,
    })();
    return release ? { status: "published", release } : { status: "none" };
  } catch (error) {
    console.error("[android-app] latest release not read", error);
    return { status: "unavailable" };
  }
}
