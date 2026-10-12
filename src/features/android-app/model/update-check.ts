import { parseLatestRelease, updateKind } from "./latest-release";

import type { AndroidRelease } from "./latest-release";

/**
 * When the Android app asks saha-fit.com for a new version, and what it shows (ui/android-update-banner.tsx). Pure: the
 * banner keeps the last answer in the phone's storage, so a new version or a required update still shows between two
 * checks, and offline.
 */

/** At most one check every 6 hours (at launch and when the app comes back to the screen). */
export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

/** localStorage: the last answer of /api/android/latest, with its time. */
export const UPDATE_CHECK_STORAGE_KEY = "sahafit-android-update";
/**
 * localStorage: the versionCode whose banner the member closed (a newer one shows again). Never a required update's: its
 * banner (during a session) closes for the current launch only (bannerState's closedThisLaunch).
 */
export const UPDATE_DISMISSED_STORAGE_KEY = "sahafit-android-update-dismissed";
/** Sent on window after a check, so every part of the page that shows the release reads it again. */
export const UPDATE_CHECKED_EVENT = "sahafit:android-update-checked";

export interface StoredUpdateCheck {
  /** Time of the check (ms). */
  checkedAt: number;
  /** The published release, or null when nothing is published. */
  release: AndroidRelease | null;
}

/**
 * "banner": a newer version, closable; "blocking": below the minimum version, a card over the app that cannot be closed;
 * "reinstall": a copy the site's APK cannot update (Google Play), a closable card that explains how to replace it.
 */
export type BannerState = "hidden" | "banner" | "blocking" | "reinstall";

export function serializeUpdateCheck(check: StoredUpdateCheck): string {
  return JSON.stringify(check);
}

/** The stored check, or null when there is none or it was not written by this code (the release is checked again). */
export function parseStoredUpdateCheck(raw: string | null): StoredUpdateCheck | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as { checkedAt?: unknown; release?: unknown };
    if (typeof value.checkedAt !== "number" || !Number.isFinite(value.checkedAt)) return null;
    if (value.release === null) return { checkedAt: value.checkedAt, release: null };
    const release = parseLatestRelease(value.release);
    return release ? { checkedAt: value.checkedAt, release } : null;
  } catch {
    return null;
  }
}

/** A check is due without a stored one, 6 hours after it, or when the phone's clock went back before it. */
export function isUpdateCheckDue(stored: StoredUpdateCheck | null, now: number): boolean {
  if (!stored) return true;
  const elapsed = now - stored.checkedAt;
  return elapsed < 0 || elapsed >= UPDATE_CHECK_INTERVAL_MS;
}

/**
 * The banner for a newer version (unless the member closed this version's banner), the blocking card below the
 * minimum version (it cannot be closed), the reinstall card for a Google Play copy (closable too, never blocking: no
 * update can free it), nothing otherwise. `sessionActive`: a run or a HIIT session is going on, which the blocking card
 * would cover (Pause, Finish): the banner until it ends, then the blocking card, even if that banner was closed.
 * `dismissedCode`: the versionCode closed and stored; `closedThisLaunch`: the one closed since the app was opened. A
 * required update's banner only heeds the latter: closed once, it would otherwise never show again during a session.
 */
export function bannerState(
  release: AndroidRelease | null,
  installedCode: number | null,
  dismissedCode: number | null,
  sessionActive = false,
  closedThisLaunch: number | null = null,
): BannerState {
  const kind = updateKind(release, installedCode);
  if (kind === "none" || !release) return "hidden";
  if (kind === "required") {
    if (!sessionActive) return "blocking";
    return release.versionCode === closedThisLaunch ? "hidden" : "banner";
  }
  if (release.versionCode === dismissedCode || release.versionCode === closedThisLaunch) return "hidden";
  return kind === "reinstall" ? "reinstall" : "banner";
}
