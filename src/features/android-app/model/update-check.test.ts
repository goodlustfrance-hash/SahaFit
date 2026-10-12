import { describe, expect, it } from "vitest";

import { bannerState, isUpdateCheckDue, parseStoredUpdateCheck, serializeUpdateCheck, UPDATE_CHECK_INTERVAL_MS } from "./update-check";
import { parseLatestRelease } from "./latest-release";

import type { AndroidRelease } from "./latest-release";

const release = parseLatestRelease({
  versionCode: 12,
  versionName: "1.2.0",
  minVersionCode: 10,
  apkUrl: "https://abc123xyz.public.blob.vercel-storage.com/android/sahafit-1.2.0-12.apk",
  sha256: "b".repeat(64),
  size: 20_000_000,
  certSha256: "c".repeat(64),
  publishedAt: "2026-10-12T08:30:00.000Z",
}) as AndroidRelease;

const NOW = Date.parse("2026-10-12T12:00:00Z");

describe("update check of the Android app", () => {
  it("checks at most every 6 hours, and again when the phone's clock went back", () => {
    expect(isUpdateCheckDue(null, NOW)).toBe(true);
    expect(isUpdateCheckDue({ checkedAt: NOW - 60_000, release }, NOW)).toBe(false);
    expect(isUpdateCheckDue({ checkedAt: NOW - UPDATE_CHECK_INTERVAL_MS + 1, release: null }, NOW)).toBe(false);
    expect(isUpdateCheckDue({ checkedAt: NOW - UPDATE_CHECK_INTERVAL_MS, release }, NOW)).toBe(true);
    expect(isUpdateCheckDue({ checkedAt: NOW + 60_000, release }, NOW)).toBe(true);
  });

  it("keeps the last answer in storage, and drops what this code did not write", () => {
    const stored = { checkedAt: NOW, release };
    expect(parseStoredUpdateCheck(serializeUpdateCheck(stored))).toEqual(stored);
    expect(parseStoredUpdateCheck(serializeUpdateCheck({ checkedAt: NOW, release: null }))).toEqual({ checkedAt: NOW, release: null });
    for (const raw of [null, "", "{", "[]", "{\"checkedAt\":\"now\",\"release\":null}", JSON.stringify({ checkedAt: NOW, release: { ...release, apkUrl: "https://evil.example/x.apk" } }), JSON.stringify({ checkedAt: NOW })]) {
      expect({ raw, stored: parseStoredUpdateCheck(raw) }).toEqual({ raw, stored: null });
    }
  });

  it("shows the banner for a newer version until the member closes it, then again for the next one", () => {
    expect(bannerState(release, 11, null)).toBe("banner");
    expect(bannerState(release, 11, 12)).toBe("hidden");
    expect(bannerState(release, 11, 11)).toBe("banner");
    expect(bannerState(release, 12, null)).toBe("hidden");
    expect(bannerState(release, 13, null)).toBe("hidden");
    expect(bannerState(null, 11, null)).toBe("hidden");
    expect(bannerState(release, null, null)).toBe("hidden");
  });

  it("blocks the app below the minimum version, even after the banner was closed", () => {
    expect(bannerState(release, 9, 12)).toBe("blocking");
    expect(bannerState(release, 5, null)).toBe("blocking");
  });

  it("never covers a run or a HIIT session with the blocking card: the banner until it ends, then the card", () => {
    expect(bannerState(release, 9, null, true)).toBe("banner");
    // Closed during the session: hidden until it ends, blocking afterwards
    expect(bannerState(release, 9, null, true, 12)).toBe("hidden");
    expect(bannerState(release, 9, null, false, 12)).toBe("blocking");
    // A session changes nothing else
    expect(bannerState(release, 11, null, true)).toBe("banner");
    expect(bannerState(release, 12, null, true)).toBe("hidden");
    expect(bannerState(release, 3, null, true)).toBe("reinstall");
  });

  it("closes a required update's banner for this launch only: a stored dismissal never hides it", () => {
    // Stored by an earlier launch (or an earlier version of the app): the banner shows again during the next session
    expect(bannerState(release, 9, 12, true)).toBe("banner");
    expect(bannerState(release, 9, 12, true, null)).toBe("banner");
    // Closed this launch: hidden for the rest of the session, the blocking card once it ends
    expect(bannerState(release, 9, 12, true, 12)).toBe("hidden");
    expect(bannerState(release, 9, 12, false, 12)).toBe("blocking");
    // Another version closed this launch changes nothing
    expect(bannerState(release, 9, null, true, 11)).toBe("banner");
  });

  it("hides a newer version's banner (or the reinstall card) closed this launch, even when it could not be stored", () => {
    expect(bannerState(release, 11, null, false, 12)).toBe("hidden");
    expect(bannerState(release, 3, null, false, 12)).toBe("hidden");
    expect(bannerState(release, 11, null, false, 11)).toBe("banner");
  });

  it("asks a Google Play copy to reinstall, closable and never blocking, even below a forced minimum", () => {
    const forced = { ...release, minVersionCode: 12 };
    for (const installed of [1, 4]) {
      expect({ installed, state: bannerState(release, installed, null) }).toEqual({ installed, state: "reinstall" });
      expect({ installed, state: bannerState(forced, installed, null) }).toEqual({ installed, state: "reinstall" });
      // Closed: until the next version
      expect({ installed, state: bannerState(forced, installed, 12) }).toEqual({ installed, state: "hidden" });
      expect({ installed, state: bannerState(forced, installed, 11) }).toEqual({ installed, state: "reinstall" });
    }
    expect(bannerState(null, 4, null)).toBe("hidden");
  });
});
