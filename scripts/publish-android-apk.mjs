/**
 * Publishes a signed Android APK on saha-fit.com (there is no Google Play listing): the APK goes to the Vercel Blob
 * store as android/sahafit-<versionName>-<versionCode>.apk, then android/latest.json says it is the current version.
 * saha-fit.com/android, /api/android/apk and the app's update check read that file (src/features/android-app).
 *
 * Usage (the android-release workflow runs it; see docs/app-android.md):
 *   BLOB_READ_WRITE_TOKEN=… node scripts/publish-android-apk.mjs \
 *     --apk app-release.apk --version-name 1.2.0 --version-code 12 --cert-sha256 <apksigner digest> [--force-update]
 *
 * --force-update raises the minimum version to this one: older apps are blocked until they update. Without it, the
 * minimum of the previous android/latest.json is kept. Refused: a versionCode that is not above the published one
 * (Android never installs an older build over a newer one), and another signing certificate than the published one
 * (Android refuses the update: every member would have to uninstall the app). A published android/latest.json that
 * cannot be read as a release stops the publication too, since neither check could be made: only
 * --replace-invalid-latest (never in the workflow; by hand, once the file has been looked at in the Blob store)
 * replaces it, with the minimum version back to 1. The token is never printed.
 */
import { createHash } from "node:crypto";
import { appendFile, readFile } from "node:fs/promises";
import { basename } from "node:path";
import { parseArgs } from "node:util";

import { BlobNotFoundError, head, put } from "@vercel/blob";

const LATEST = "android/latest.json";
const APK_CONTENT_TYPE = "application/vnd.android.package-archive";
// The same rules as src/features/android-app/model/latest-release.ts: the site ignores a file that breaks them
const VERSION_NAME = /^[0-9A-Za-z][0-9A-Za-z.+_-]{0,31}$/;
// The word of the test builds (android.yml names them debug-<run>): the site ignores a release named with it
const TEST_BUILD_WORD = /debug/i;
const MAX_VERSION_CODE = 2_100_000_000;
const BLOB_HOST = /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i;
// Codes 1 to 4 were the Google Play builds (LAST_PLAY_VERSION_CODE in latest-release.ts): the app tells those copies to
// reinstall, so a published APK must never use one
const LAST_PLAY_VERSION_CODE = 4;

const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";

/** Stops with a message (never the token, should an error ever carry it). */
function fail(message) {
  console.error(`publish-android-apk: ${token ? message.replaceAll(token, "***") : message}`);
  process.exit(1);
}

function certificateDigest(value) {
  const hex = value.trim().replace(/:/g, "");
  if (!/^[0-9a-f]{64}$/i.test(hex)) return null;
  return hex.toUpperCase().match(/.{2}/g).join(":");
}

function readArguments() {
  let values;
  try {
    ({ values } = parseArgs({
      options: {
        apk: { type: "string" },
        "version-name": { type: "string" },
        "version-code": { type: "string" },
        "cert-sha256": { type: "string" },
        "force-update": { type: "boolean", default: false },
        "replace-invalid-latest": { type: "boolean", default: false },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch (error) {
    fail(error.message);
  }
  const versionName = values["version-name"] ?? "";
  const versionCode = /^\d+$/.test(values["version-code"] ?? "") ? Number(values["version-code"]) : Number.NaN;
  const certSha256 = certificateDigest(values["cert-sha256"] ?? "");
  if (!values.apk) fail("--apk <file> is required");
  if (!VERSION_NAME.test(versionName)) fail(`--version-name "${versionName}" must look like 1.2.0 (letters, digits, . + _ -; 32 at most)`);
  if (TEST_BUILD_WORD.test(versionName)) fail(`--version-name "${versionName}" must not contain "debug" (the word of the test builds)`);
  if (!Number.isInteger(versionCode) || versionCode < 1 || versionCode > MAX_VERSION_CODE)
    fail("--version-code must be a positive integer");
  if (versionCode <= LAST_PLAY_VERSION_CODE) {
    fail(
      `--version-code ${versionCode}: 1 to ${LAST_PLAY_VERSION_CODE} were the Google Play builds, the app would take this APK for one of them`,
    );
  }
  if (!certSha256) fail("--cert-sha256 must be the 64 hex digits of the signing certificate's SHA-256 (apksigner --print-certs)");
  return {
    apk: values.apk,
    versionName,
    versionCode,
    certSha256,
    forceUpdate: values["force-update"],
    replaceInvalidLatest: values["replace-invalid-latest"],
  };
}

/**
 * The release published now, or null when there is none (the first publication). A file that is there but is not a
 * release stops here (fail closed: the versionCode and certificate checks need it), unless `replaceInvalid`.
 */
async function readPublished(replaceInvalid) {
  let url;
  try {
    ({ url } = await head(LATEST, { token }));
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  }
  // The file is cached 60 s by the CDN; the query asks for a fresh copy
  const response = await fetch(`${url}?read=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`${LATEST} answered ${response.status}`);
  const published = await response.json().catch(() => null);
  const valid =
    published &&
    Number.isInteger(published.versionCode) &&
    Number.isInteger(published.minVersionCode) &&
    typeof published.certSha256 === "string" &&
    certificateDigest(published.certSha256);
  if (!valid) {
    if (!replaceInvalid) {
      fail(
        `the published ${LATEST} is not a valid release: the versionCode and signing certificate cannot be checked against ` +
          "it, so nothing is published. Look at the file in Vercel > Storage > the Blob store; to replace it anyway, run this " +
          "script by hand with --replace-invalid-latest (docs/app-android.md, 'Si l'exécution échoue').",
      );
    }
    console.warn(`publish-android-apk: the published ${LATEST} is not valid: it is replaced (--replace-invalid-latest, minimum version 1)`);
    return null;
  }
  return { ...published, certSha256: certificateDigest(published.certSha256) };
}

async function main() {
  const { apk, versionName, versionCode, certSha256, forceUpdate, replaceInvalidLatest } = readArguments();
  if (!token) fail("BLOB_READ_WRITE_TOKEN is not set: copy it from Vercel > Storage > the Blob store (docs/app-android.md)");

  let file;
  try {
    file = await readFile(apk);
  } catch {
    fail(`APK not found: ${apk}`);
  }
  // An APK is a zip file
  if (file.length < 4 || file.readUInt32LE(0) !== 0x04034b50) fail(`${basename(apk)} is not an APK`);

  const published = await readPublished(replaceInvalidLatest);
  if (published && versionCode <= published.versionCode) {
    fail(`versionCode ${versionCode} is not above the published ${published.versionCode}: Android would not install it as an update`);
  }
  if (published && published.certSha256 !== certSha256) {
    fail(
      `this APK is signed with another key (${certSha256}) than the published one (${published.certSha256}): ` +
        "Android would refuse the update. Sign it with the SahaFit key (docs/app-android.md, 'Clé de signature').",
    );
  }

  const sha256 = createHash("sha256").update(file).digest("hex");
  const pathname = `android/sahafit-${versionName}-${versionCode}.apk`;
  let uploaded;
  try {
    // One address per version, kept by the CDN (it never changes); never overwritten
    uploaded = await put(pathname, file, {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: APK_CONTENT_TYPE,
      multipart: true,
      token,
    });
  } catch (error) {
    if (/already exists/i.test(error?.message ?? "")) {
      fail(`${pathname} is already published: start a new run of android-release (a re-run keeps the same versionCode)`);
    }
    throw error;
  }
  const apkUrl = new URL(uploaded.url);
  if (apkUrl.protocol !== "https:" || !BLOB_HOST.test(apkUrl.hostname)) fail(`unexpected address of the uploaded APK: ${uploaded.url}`);

  const release = {
    versionCode,
    versionName,
    minVersionCode: forceUpdate ? versionCode : Math.min(published?.minVersionCode ?? 1, versionCode),
    apkUrl: uploaded.url,
    sha256,
    size: file.length,
    certSha256,
    publishedAt: new Date().toISOString(),
  };
  await put(LATEST, `${JSON.stringify(release, null, 2)}\n`, {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    // The site reads it again within minutes; the CDN must not keep an old one longer
    cacheControlMaxAge: 60,
    token,
  });

  const lines = [
    `Published SahaFit ${versionName} (versionCode ${versionCode}) on saha-fit.com/android`,
    `- APK: ${release.apkUrl} (${(release.size / 1024 / 1024).toFixed(1)} MB)`,
    `- SHA-256: ${sha256}`,
    `- Certificate SHA-256: ${certSha256}`,
    `- Minimum version: ${release.minVersionCode}${forceUpdate ? " (forced update: older apps are blocked)" : ""}`,
  ];
  console.log(lines.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
