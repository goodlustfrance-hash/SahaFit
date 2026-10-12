/**
 * The Android app published on saha-fit.com (there is no Google Play listing): android/latest.json in the Vercel Blob
 * store, written by scripts/publish-android-apk.mjs at the end of the android-release workflow. Pure: the server, the
 * API routes and the app's update check all read it through parseLatestRelease, which keeps nothing it cannot trust
 * (the APK address ends up in a browser that installs what it downloads).
 */

import { paths } from "@/shared/constants/paths";
import { preferredLocale } from "@/shared/constants/locale-preference";
import { SiteConfig } from "@/shared/config/site-config";

/** Pathname of the release file in the Blob store (the APK sits next to it: android/sahafit-<name>-<code>.apk). */
export const LATEST_RELEASE_PATHNAME = "android/latest.json";

/** Highest versionCode Android accepts. */
export const MAX_VERSION_CODE = 2_100_000_000;

/**
 * Highest versionCode ever built for Google Play: android-release runs 1 to 4 made the bundles uploaded there, and Play
 * App Signing re-signed them with Google's key, not the SahaFit one. Android refuses an APK of saha-fit.com over such a
 * copy ("Application non installée"): it can only be uninstalled and replaced. Every APK published on saha-fit.com comes
 * from a later run (a higher code). Never change it.
 */
export const LAST_PLAY_VERSION_CODE = 4;

export interface AndroidRelease {
  /** Android's versionCode of the APK (the android-release run number): what update checks compare. */
  versionCode: number;
  /** Version shown to members, e.g. "1.2.0". */
  versionName: string;
  /** Installed versions below this one are blocked until they update (raised by the workflow's force_update). */
  minVersionCode: number;
  /** Public address of the APK in the Blob store. */
  apkUrl: string;
  /** SHA-256 of the APK file, lowercase hex. */
  sha256: string;
  /** Size of the APK in bytes. */
  size: number;
  /** SHA-256 of the signing certificate, "AB:CD:…" (32 pairs): the same for every version, or updates fail. */
  certSha256: string;
  /** ISO date of the publication. */
  publishedAt: string;
}

/**
 * What an installed app compared with the published release has to do. "reinstall": a newer version exists, but this
 * copy cannot install it over itself (a Google Play copy, a test build): uninstall it, then install from the site.
 */
export type UpdateKind = "none" | "available" | "required" | "reinstall";

// The same rules as scripts/publish-android-apk.mjs, which refuses to write anything else
const VERSION_NAME = /^[0-9A-Za-z][0-9A-Za-z.+_-]{0,31}$/;
// The word of the test builds (android.yml): a release named with it ("1.3.1-debugfix") is refused everywhere, by the
// android-release workflow, the publisher and here, so no release can ever pass for a test build
const TEST_BUILD_WORD = /debug/i;
// Exactly what android.yml sets (SAHAFIT_VERSION_NAME: debug-${{ github.run_number }})
const TEST_BUILD_NAME = /^debug-\d+$/;
const SHA256_HEX = /^[0-9a-f]{64}$/i;
// One store: <store id>.public.blob.vercel-storage.com, never a look-alike such as vercel-storage.com.evil.example
const BLOB_HOST = /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i;
const MAX_APK_BYTES = 1024 ** 3;

const isPositiveInteger = (value: unknown, max = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0 && value <= max;

/** A versionCode from anywhere (App.getInfo().build is a string): a positive integer, else null. */
export function parseVersionCode(value: unknown): number | null {
  const code = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value;
  return isPositiveInteger(code, MAX_VERSION_CODE) ? code : null;
}

/** An https address of the Blob store's android/ folder ending in .apk, else null. */
export function parseApkUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const plain = url.protocol === "https:" && !url.username && !url.password && !url.port && !url.search && !url.hash;
  return plain && BLOB_HOST.test(url.hostname) && /^\/android\/[^/]+\.apk$/i.test(url.pathname) ? url.toString() : null;
}

/** A certificate digest as apksigner ("ab12…") or keytool ("AB:12:…") prints it, as "AB:12:…"; else null. */
export function parseCertSha256(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const hex = value.trim().replace(/:/g, "");
  if (!SHA256_HEX.test(hex)) return null;
  return hex.toUpperCase().match(/.{2}/g)!.join(":");
}

/** The content of android/latest.json, or null when anything in it is missing or not what the publisher writes. */
export function parseLatestRelease(value: unknown): AndroidRelease | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  // Numbers in the file: a string is not what the publisher writes
  const versionCode = typeof raw.versionCode === "number" ? parseVersionCode(raw.versionCode) : null;
  const minVersionCode = typeof raw.minVersionCode === "number" ? parseVersionCode(raw.minVersionCode) : null;
  const apkUrl = parseApkUrl(raw.apkUrl);
  const certSha256 = parseCertSha256(raw.certSha256);
  const publishedAt = typeof raw.publishedAt === "string" ? Date.parse(raw.publishedAt) : Number.NaN;
  if (versionCode === null || minVersionCode === null || minVersionCode > versionCode || !apkUrl || !certSha256) return null;
  if (typeof raw.versionName !== "string" || !VERSION_NAME.test(raw.versionName) || TEST_BUILD_WORD.test(raw.versionName)) return null;
  if (typeof raw.sha256 !== "string" || !SHA256_HEX.test(raw.sha256) || !isPositiveInteger(raw.size, MAX_APK_BYTES)) return null;
  if (!Number.isFinite(publishedAt)) return null;
  return {
    versionCode,
    versionName: raw.versionName,
    minVersionCode,
    apkUrl,
    sha256: raw.sha256.toLowerCase(),
    size: raw.size,
    certSha256,
    publishedAt: new Date(publishedAt).toISOString(),
  };
}

/**
 * Test builds of android.yml are named "debug-<run>" (SAHAFIT_VERSION_NAME): signed with the shared test key, so no
 * published APK installs over them. The update message leaves them alone. Only that exact form: a release whose name
 * merely contains "debug" ("1.3.1-debugfix", refused by the publisher anyway) would otherwise never be told to update.
 */
export function isDebugBuild(versionName: string): boolean {
  return TEST_BUILD_NAME.test(versionName);
}

/**
 * "required" when the installed app is below the release's minimum, "available" when the release is newer, "reinstall"
 * instead of both for a copy that no APK of the site can update (versionCode up to LAST_PLAY_VERSION_CODE: Google Play,
 * or a test build, versionCode 1), "none" when the app is up to date, or when either side is unknown (an update is
 * never asked for on a guess).
 */
export function updateKind(release: Pick<AndroidRelease, "versionCode" | "minVersionCode"> | null, installedCode: number | null): UpdateKind {
  // minVersionCode <= versionCode (parseLatestRelease): an app below the minimum is always behind the release
  if (!release || installedCode === null || release.versionCode <= installedCode) return "none";
  if (installedCode <= LAST_PLAY_VERSION_CODE) return "reinstall";
  return installedCode < release.minVersionCode ? "required" : "available";
}

/** https://saha-fit.com/android, the download page to type in Chrome by hand: the site answers in the visitor's language. */
export const DOWNLOAD_PAGE_LINK = `${SiteConfig.prodUrl}${paths.androidApp}`;

/** https://saha-fit.com/<locale>/android, the download page, in a language of the site (French otherwise). */
export function downloadPageUrl(locale: string): string {
  return `${SiteConfig.prodUrl}/${preferredLocale(locale)}${paths.androidApp}`;
}

/** "1.2.0 (7)": the name members read, with the code that tells two builds of the same name apart. */
export function versionLabel(versionName: string, versionCode: number | string): string {
  return `${versionName} (${versionCode})`;
}
