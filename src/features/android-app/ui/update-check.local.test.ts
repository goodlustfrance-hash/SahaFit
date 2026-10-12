import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({ open: vi.fn(async () => undefined), getInfo: vi.fn() }));
vi.mock("@capacitor/browser", () => ({ Browser: { open: native.open } }));
vi.mock("@capacitor/app", () => ({ App: { getInfo: native.getInfo } }));

import { UPDATE_CHECK_INTERVAL_MS, UPDATE_CHECK_STORAGE_KEY, UPDATE_CHECKED_EVENT } from "../model/update-check";
import {
  checkForUpdate,
  closeForThisLaunch,
  dismissVersionCode,
  fetchLatestRelease,
  installedAppVersion,
  openDownloadPage,
  openDownloadPageOutside,
  readClosedThisLaunch,
  readDismissedVersionCode,
  readStoredUpdateCheck,
} from "./update-check.local";

const published = {
  versionCode: 7,
  versionName: "1.2.0",
  minVersionCode: 5,
  apkUrl: "https://abc123xyz.public.blob.vercel-storage.com/android/sahafit-1.2.0-7.apk",
  sha256: "d".repeat(64),
  size: 20_000_000,
  certSha256: Array(32).fill("EE").join(":"),
  publishedAt: "2026-10-12T08:30:00.000Z",
};

/** A window with a working (or failing) localStorage, as the WebView gives it. */
function stubWindow(storage: "memory" | "throwing") {
  const items = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => {
      if (storage === "throwing") throw new Error("SecurityError");
      return items.get(key) ?? null;
    },
    setItem: (key: string, value: string) => {
      if (storage === "throwing") throw new Error("QuotaExceededError");
      items.set(key, value);
    },
  };
  const target = new EventTarget();
  const events: string[] = [];
  target.addEventListener(UPDATE_CHECKED_EVENT, () => events.push(UPDATE_CHECKED_EVENT));
  vi.stubGlobal("window", Object.assign(target, { localStorage }));
  return { items, events };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-12T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("update check in the Android app", () => {
  it("asks saha-fit.com, keeps the answer and tells the page, then waits 6 hours", async () => {
    const { items, events } = stubWindow("memory");
    const fetchMock = vi.fn(async () => Response.json(published));
    vi.stubGlobal("fetch", fetchMock);

    const check = await checkForUpdate();
    expect(check?.release?.versionCode).toBe(7);
    expect(fetchMock).toHaveBeenCalledWith("/api/android/latest", { cache: "no-store" });
    expect(events).toEqual([UPDATE_CHECKED_EVENT]);
    expect(readStoredUpdateCheck()).toEqual(check);

    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS - 1000);
    expect(await checkForUpdate()).toEqual(check);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // The button of saha-fit.com/android asks at once
    await checkForUpdate({ force: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(items.has(UPDATE_CHECK_STORAGE_KEY)).toBe(true);
  });

  it("keeps 'nothing published' as an answer, but never an error or an invalid release", async () => {
    stubWindow("memory");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "not_published" }, { status: 404 })));
    expect(await fetchLatestRelease()).toBeNull();
    expect((await checkForUpdate())?.release).toBeNull();

    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    await expect(checkForUpdate({ force: true })).rejects.toThrow("500");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ...published, apkUrl: "https://evil.example/android/x.apk" })));
    await expect(checkForUpdate({ force: true })).rejects.toThrow("invalid");
    expect(readStoredUpdateCheck()?.release).toBeNull();
  });

  it("keeps the stored release, a forced update included, when saha-fit.com cannot read the store (503)", async () => {
    stubWindow("memory");
    const forced = { ...published, minVersionCode: 7 };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(forced)));
    await checkForUpdate();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "unavailable" }, { status: 503 })));
    await expect(fetchLatestRelease()).rejects.toThrow("503");
    await expect(checkForUpdate({ force: true })).rejects.toThrow("503");
    expect(readStoredUpdateCheck()?.release?.minVersionCode).toBe(7);
  });

  it("takes only the route's own 404 for 'nothing published', not one from a proxy or a captive portal", async () => {
    stubWindow("memory");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(published)));
    await checkForUpdate();
    for (const answer of [new Response("<html>Not found</html>", { status: 404 }), Response.json({ error: "other" }, { status: 404 })]) {
      vi.stubGlobal("fetch", vi.fn(async () => answer));
      await expect(checkForUpdate({ force: true })).rejects.toThrow("404");
    }
    expect(readStoredUpdateCheck()?.release?.versionCode).toBe(7);
  });

  it("works when the phone's storage cannot be used (the next launch asks again)", async () => {
    stubWindow("throwing");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(published)));
    expect((await checkForUpdate())?.release?.versionCode).toBe(7);
    expect(readStoredUpdateCheck()).toBeNull();
    dismissVersionCode(7);
    expect(readDismissedVersionCode()).toBeNull();
  });

  it("remembers the closed banner by versionCode", () => {
    stubWindow("memory");
    expect(readDismissedVersionCode()).toBeNull();
    dismissVersionCode(7);
    expect(readDismissedVersionCode()).toBe(7);
  });

  it("keeps a banner closed for this launch in memory only, never in the phone's storage", () => {
    const { items } = stubWindow("memory");
    expect(readClosedThisLaunch()).toBeNull();
    closeForThisLaunch(7);
    expect(readClosedThisLaunch()).toBe(7);
    expect(items.size).toBe(0);
    expect(readDismissedVersionCode()).toBeNull();
  });
});

describe("native side of the update check", () => {
  it("reads the installed version, and opens saha-fit.com/android in a browser tab in the member's language", async () => {
    native.getInfo.mockResolvedValue({ version: "debug-57", build: "1" });
    expect(await installedAppVersion()).toEqual({ name: "debug-57", code: 1 });
    native.getInfo.mockResolvedValue({ version: "1.2.0", build: "" });
    expect(await installedAppVersion()).toEqual({ name: "1.2.0", code: null });
    await openDownloadPage("ru");
    expect(native.open).toHaveBeenCalledWith({ url: "https://saha-fit.com/ru/android" });
  });
});

describe("saha-fit.com/android out of the app, on a copy without the Browser plugin", () => {
  const apkUrl = published.apkUrl;

  /** window.open of the WebView: Capacitor keeps saha-fit.com inside the app, and hands any other host to Chrome. */
  function stubOpen(behaviour: "ok" | "throwing" = "ok") {
    const open = vi.fn<(url: string, target?: string) => null>(() => {
      if (behaviour === "throwing") throw new Error("blocked");
      return null;
    });
    vi.stubGlobal("window", { open });
    return open;
  }

  afterEach(() => {
    native.open.mockReset();
    native.open.mockImplementation(async () => undefined);
  });

  it("opens a Chrome tab with the plugin, and nothing else", async () => {
    const open = stubOpen();
    expect(await openDownloadPageOutside("es", apkUrl)).toBe("page");
    expect(native.open).toHaveBeenCalledWith({ url: "https://saha-fit.com/es/android" });
    expect(open).not.toHaveBeenCalled();
  });

  it("hands the release's APK (the Blob store, not the app's host) to Chrome when the plugin is missing", async () => {
    const open = stubOpen();
    native.open.mockRejectedValue(new Error("\"Browser\" plugin is not implemented on android"));
    expect(await openDownloadPageOutside("fr", apkUrl)).toBe("apk");
    expect(open).toHaveBeenCalledWith(apkUrl, "_blank");
    // Never saha-fit.com: the WebView would keep it, back on the same reinstall card
    expect(open.mock.calls.some(([url]) => String(url).includes("saha-fit.com"))).toBe(false);
  });

  it("shows the address to open by hand when no APK is known, or one that is not the store's, or nothing opens", async () => {
    native.open.mockRejectedValue(new Error("not implemented"));
    for (const unknown of [null, "https://saha-fit.com/fr/android", "https://evil.example/android/x.apk"]) {
      const open = stubOpen();
      expect({ unknown, opening: await openDownloadPageOutside("fr", unknown) }).toEqual({ unknown, opening: "copy" });
      expect(open).not.toHaveBeenCalled();
    }
    stubOpen("throwing");
    expect(await openDownloadPageOutside("fr", apkUrl)).toBe("copy");
  });

  it("never rejects, even when the plugin module itself cannot load", async () => {
    stubOpen();
    native.open.mockImplementation(() => {
      throw new Error("bridge missing");
    });
    await expect(openDownloadPageOutside("ar", null)).resolves.toBe("copy");
  });
});
