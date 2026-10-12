import {
  isUpdateCheckDue,
  parseStoredUpdateCheck,
  serializeUpdateCheck,
  UPDATE_CHECK_STORAGE_KEY,
  UPDATE_CHECKED_EVENT,
  UPDATE_DISMISSED_STORAGE_KEY,
} from "../model/update-check";
import { downloadPageUrl, parseApkUrl, parseLatestRelease, parseVersionCode } from "../model/latest-release";

import type { StoredUpdateCheck } from "../model/update-check";
import type { AndroidRelease } from "../model/latest-release";

/**
 * The Android app's side of the update check: the phone's storage (a private window or a full storage must never stop
 * the app, hence every access in try/catch), the question to saha-fit.com, and the two native plugins it needs. Only
 * loaded inside the Android app (the plugins are imported on first use).
 */

export function readStoredUpdateCheck(): StoredUpdateCheck | null {
  try {
    return parseStoredUpdateCheck(window.localStorage.getItem(UPDATE_CHECK_STORAGE_KEY));
  } catch {
    return null;
  }
}

function storeUpdateCheck(check: StoredUpdateCheck): void {
  try {
    window.localStorage.setItem(UPDATE_CHECK_STORAGE_KEY, serializeUpdateCheck(check));
  } catch {
    // Not kept: the next launch asks again
  }
}

/** The versionCode whose banner the member closed. */
export function readDismissedVersionCode(): number | null {
  try {
    return parseVersionCode(window.localStorage.getItem(UPDATE_DISMISSED_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function dismissVersionCode(versionCode: number): void {
  try {
    window.localStorage.setItem(UPDATE_DISMISSED_STORAGE_KEY, String(versionCode));
  } catch {
    // Not kept: the banner shows again at the next launch
  }
}

// The page lives as long as the app is open: what the member closed since this launch, never written anywhere
let closedThisLaunch: number | null = null;

/** The versionCode whose banner the member closed since the app was opened (null at each launch). */
export function readClosedThisLaunch(): number | null {
  return closedThisLaunch;
}

/** Closes a banner until the app is opened again: a required update's (never stored), and any other one too. */
export function closeForThisLaunch(versionCode: number): void {
  closedThisLaunch = versionCode;
}

/** The route's own 404 ({"error":"not_published"}), not one from a proxy or a captive portal on the way. */
async function isNotPublished(response: Response): Promise<boolean> {
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  return body?.error === "not_published";
}

/**
 * The published release (null while nothing is published); throws when saha-fit.com cannot answer a valid one, the
 * store being unreachable (503) included: the stored answer then stays, a forced update with it.
 */
export async function fetchLatestRelease(): Promise<AndroidRelease | null> {
  const response = await fetch("/api/android/latest", { cache: "no-store" });
  if (response.status === 404 && (await isNotPublished(response))) return null;
  if (!response.ok) throw new Error(`/api/android/latest answered ${response.status}`);
  const release = parseLatestRelease(await response.json());
  if (!release) throw new Error("/api/android/latest answered an invalid release");
  return release;
}

/**
 * Asks saha-fit.com when a check is due (or `force`), keeps the answer and tells the page (UPDATE_CHECKED_EVENT).
 * Returns the check in force: the stored one when none was due. Throws when offline: the stored answer stays.
 */
export async function checkForUpdate(options: { force?: boolean } = {}): Promise<StoredUpdateCheck | null> {
  const now = Date.now();
  const stored = readStoredUpdateCheck();
  if (!options.force && !isUpdateCheckDue(stored, now)) return stored;
  const check = { checkedAt: now, release: await fetchLatestRelease() };
  storeUpdateCheck(check);
  window.dispatchEvent(new Event(UPDATE_CHECKED_EVENT));
  return check;
}

/** The installed app's version: its name and its versionCode (null when Android gives none that can be compared). */
export async function installedAppVersion(): Promise<{ name: string; code: number | null }> {
  const { App } = await import("@capacitor/app");
  const info = await App.getInfo();
  return { name: info.version, code: parseVersionCode(info.build) };
}

/** Opens the APK in a browser tab, which downloads it: Android then installs it over the app, data kept. */
export async function openApkDownload(apkUrl: string): Promise<void> {
  const { Browser } = await import("@capacitor/browser");
  await Browser.open({ url: apkUrl });
}

/**
 * Opens saha-fit.com/<locale>/android in a browser tab: a copy the APK cannot update (Google Play) is replaced from
 * there, and the file Chrome downloads stays in its downloads once this copy is uninstalled.
 */
export async function openDownloadPage(locale: string): Promise<void> {
  const { Browser } = await import("@capacitor/browser");
  await Browser.open({ url: downloadPageUrl(locale) });
}

/**
 * How saha-fit.com/android was opened out of the app: "page" (a Chrome tab), "apk" (the APK handed to Chrome, which
 * downloads it) or "copy" (nothing could leave the app: the member opens the address in Chrome by hand).
 */
export type DownloadPageOpening = "page" | "apk" | "copy";

/**
 * openDownloadPage, for copies that may not have the native Browser plugin (android-release run 1, test builds before
 * 2026-10-01): there it rejects, and window.open of saha-fit.com would stay inside the app (Capacitor keeps its own
 * host), back on the same reinstall card. Capacitor hands any other host to the phone's browser: the APK of the release
 * (the Blob store) when known, which Chrome downloads; otherwise "copy". Never rejects.
 */
export async function openDownloadPageOutside(locale: string, apkUrl: string | null): Promise<DownloadPageOpening> {
  try {
    await openDownloadPage(locale);
    return "page";
  } catch {
    // No Browser plugin in this copy: below
  }
  const url = parseApkUrl(apkUrl);
  if (!url) return "copy";
  try {
    window.open(url, "_blank");
    return "apk";
  } catch {
    return "copy";
  }
}
