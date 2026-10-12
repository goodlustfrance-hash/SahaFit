import { describe, expect, it } from "vitest";

import {
  DOWNLOAD_PAGE_LINK,
  downloadPageUrl,
  isDebugBuild,
  LAST_PLAY_VERSION_CODE,
  parseApkUrl,
  parseCertSha256,
  parseLatestRelease,
  parseVersionCode,
  updateKind,
  versionLabel,
} from "./latest-release";

const SHA = "a".repeat(64);
const CERT_HEX = "0123456789abcdef".repeat(4);
const CERT = "01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF";
const APK = "https://abc123xyz.public.blob.vercel-storage.com/android/sahafit-1.2.0-7.apk";

const published = {
  versionCode: 7,
  versionName: "1.2.0",
  minVersionCode: 5,
  apkUrl: APK,
  sha256: SHA,
  size: 24_500_000,
  certSha256: CERT_HEX,
  publishedAt: "2026-10-12T08:30:00.000Z",
};

describe("android/latest.json", () => {
  it("keeps a release written by the publisher, with the certificate as AB:CD:… pairs", () => {
    expect(parseLatestRelease(published)).toEqual({ ...published, certSha256: CERT });
    const uppercase = { ...published, sha256: SHA.toUpperCase(), certSha256: CERT.toLowerCase() };
    expect(parseLatestRelease(uppercase)).toEqual({ ...published, certSha256: CERT });
  });

  it("refuses version codes that are not positive integers, and a minimum above the version", () => {
    for (const versionCode of [0, -1, 1.5, "7", Number.NaN, 2_100_000_001, null]) {
      expect({ versionCode, release: parseLatestRelease({ ...published, versionCode }) }).toEqual({ versionCode, release: null });
    }
    for (const minVersionCode of [0, 2.5, "5", 8, undefined]) {
      expect({ minVersionCode, release: parseLatestRelease({ ...published, minVersionCode }) }).toEqual({ minVersionCode, release: null });
    }
    expect(parseLatestRelease({ ...published, minVersionCode: 7 })?.minVersionCode).toBe(7);
  });

  it("only links to an APK of the store's android folder, over https", () => {
    for (const apkUrl of [
      "http://abc123xyz.public.blob.vercel-storage.com/android/sahafit-1.2.0-7.apk",
      "https://evil.example/android/sahafit.apk",
      "https://abc123xyz.public.blob.vercel-storage.com.evil.example/android/sahafit.apk",
      "https://public.blob.vercel-storage.com/android/sahafit.apk",
      "https://a.b.public.blob.vercel-storage.com/android/sahafit.apk",
      "https://abc123xyz.blob.vercel-storage.com/android/sahafit.apk",
      "https://user:pass@abc123xyz.public.blob.vercel-storage.com/android/sahafit.apk",
      "https://abc123xyz.public.blob.vercel-storage.com:8443/android/sahafit.apk",
      "https://abc123xyz.public.blob.vercel-storage.com/android/sahafit.apk?download=1",
      "https://abc123xyz.public.blob.vercel-storage.com/other/sahafit.apk",
      "https://abc123xyz.public.blob.vercel-storage.com/android/sahafit.zip",
      "javascript:alert(1)//.apk",
      "not a url",
      42,
    ]) {
      expect({ apkUrl, parsed: parseApkUrl(apkUrl) }).toEqual({ apkUrl, parsed: null });
      expect({ apkUrl, release: parseLatestRelease({ ...published, apkUrl }) }).toEqual({ apkUrl, release: null });
    }
    expect(parseApkUrl(APK)).toBe(APK);
  });

  it("refuses a file hash, certificate, size, version name or date that the publisher would not write", () => {
    for (const change of [
      { sha256: "a".repeat(63) },
      { sha256: "g".repeat(64) },
      { certSha256: "01:23" },
      { certSha256: undefined },
      { size: 0 },
      { size: 12.5 },
      { size: 2 * 1024 ** 3 },
      { versionName: "" },
      { versionName: "1.0 beta" },
      { versionName: "<script>" },
      { versionName: "1".repeat(33) },
      // The test builds' word: such a release would pass for one (isDebugBuild), the publisher refuses it too
      { versionName: "1.3.1-debugfix" },
      { versionName: "debug-57" },
      { versionName: "1.0-DEBUG" },
      { publishedAt: "yesterday" },
      { publishedAt: 1_760_000_000_000 },
    ]) {
      expect({ change, release: parseLatestRelease({ ...published, ...change }) }).toEqual({ change, release: null });
    }
    for (const value of [null, undefined, "{}", [], 7]) expect(parseLatestRelease(value)).toBeNull();
  });

  it("reads certificate digests as apksigner and keytool print them", () => {
    expect(parseCertSha256(CERT_HEX)).toBe(CERT);
    expect(parseCertSha256(` ${CERT} `)).toBe(CERT);
    expect(parseCertSha256(CERT_HEX.slice(2))).toBeNull();
  });

  it("reads the installed app's versionCode (App.getInfo().build is a string)", () => {
    expect(parseVersionCode("7")).toBe(7);
    expect(parseVersionCode(" 12 ")).toBe(12);
    expect(parseVersionCode(12)).toBe(12);
    for (const value of ["", "1.0", "0", "-3", "abc", undefined, null, 0]) expect(parseVersionCode(value)).toBeNull();
  });
});

describe("version comparison", () => {
  const release = { versionCode: 12, minVersionCode: 10 };

  it("offers a newer version, blocks below the minimum, and leaves the newest app alone", () => {
    expect(updateKind(release, 11)).toBe("available");
    expect(updateKind(release, 10)).toBe("available");
    expect(updateKind(release, 9)).toBe("required");
    expect(updateKind(release, LAST_PLAY_VERSION_CODE + 1)).toBe("required");
    expect(updateKind(release, 12)).toBe("none");
    // A build newer than the published one (a release not yet published)
    expect(updateKind(release, 14)).toBe("none");
  });

  it("asks a Google Play copy (versionCode up to 4) or a test build (versionCode 1) to reinstall, never to update", () => {
    expect(LAST_PLAY_VERSION_CODE).toBe(4);
    for (const installed of [1, 2, 3, 4]) {
      expect({ installed, kind: updateKind(release, installed) }).toEqual({ installed, kind: "reinstall" });
      // Even below a forced minimum: no APK of the site installs over it, so nothing can block it
      expect({ installed, kind: updateKind({ versionCode: 12, minVersionCode: 12 }, installed) }).toEqual({ installed, kind: "reinstall" });
      expect({ installed, kind: updateKind({ versionCode: 5, minVersionCode: 1 }, installed) }).toEqual({ installed, kind: "reinstall" });
    }
    // Nothing newer than the copy: nothing to say
    expect(updateKind({ versionCode: 4, minVersionCode: 1 }, 4)).toBe("none");
  });

  it("never asks for an update on a guess", () => {
    expect(updateKind(null, 3)).toBe("none");
    expect(updateKind(null, 11)).toBe("none");
    expect(updateKind(release, null)).toBe("none");
  });

  it("tells test builds (android.yml names them exactly debug-<run>) from releases", () => {
    for (const name of ["debug-57", "debug-1"]) expect({ name, debug: isDebugBuild(name) }).toEqual({ name, debug: true });
    // Only that form: a name merely containing "debug" would otherwise never be told to update
    for (const name of ["1.2.0", "1.0", "", "1.3.1-debugfix", "1.0-debug", "DEBUG", "debug", "debug-", "debug-57a", "xdebug-57", "Debug-57"]) {
      expect({ name, debug: isDebugBuild(name) }).toEqual({ name, debug: false });
    }
  });

  it("labels a version with its code", () => {
    expect(versionLabel("1.2.0", 7)).toBe("1.2.0 (7)");
  });

  it("links to the download page of saha-fit.com in a language of the site", () => {
    expect(downloadPageUrl("ar")).toBe("https://saha-fit.com/ar/android");
    expect(downloadPageUrl("zh-CN")).toBe("https://saha-fit.com/zh-CN/android");
    expect(downloadPageUrl("de")).toBe("https://saha-fit.com/fr/android");
    // The address a copy without the Browser plugin shows, to type in Chrome
    expect(DOWNLOAD_PAGE_LINK).toBe("https://saha-fit.com/android");
  });
});
