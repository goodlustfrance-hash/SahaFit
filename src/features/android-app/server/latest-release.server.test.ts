import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_store_secret" as string | undefined }));
const blob = vi.hoisted(() => {
  class BlobNotFoundError extends Error {}
  return { head: vi.fn(), BlobNotFoundError };
});
const cache = vi.hoisted(() => ({ unstable_cache: vi.fn((fn: () => unknown) => fn) }));
vi.mock("@/env", () => ({ env }));
vi.mock("@vercel/blob", () => blob);
vi.mock("next/cache", () => cache);

import { getLatestAndroidRelease, LATEST_RELEASE_REVALIDATE_SECONDS } from "./latest-release.server";

const LATEST_URL = "https://abc123xyz.public.blob.vercel-storage.com/android/latest.json";
const published = {
  versionCode: 7,
  versionName: "1.2.0",
  minVersionCode: 5,
  apkUrl: "https://abc123xyz.public.blob.vercel-storage.com/android/sahafit-1.2.0-7.apk",
  sha256: "d".repeat(64),
  size: 20_000_000,
  certSha256: "E".repeat(64),
  publishedAt: "2026-10-12T08:30:00.000Z",
};

beforeEach(() => {
  env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_store_secret";
  blob.head.mockReset().mockResolvedValue({ url: LATEST_URL });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  cache.unstable_cache.mockClear();
});

describe("latest Android release on the server", () => {
  it("finds the file with the store's token and reads it, cached 5 minutes without the token in the key", async () => {
    const fetchMock = vi.fn(async () => Response.json(published));
    vi.stubGlobal("fetch", fetchMock);
    const read = await getLatestAndroidRelease();
    expect(read.status).toBe("published");
    const release = read.status === "published" ? read.release : null;
    expect(release?.versionCode).toBe(7);
    expect(release?.certSha256).toMatch(/^EE:EE:/);
    expect(blob.head).toHaveBeenCalledWith("android/latest.json", { token: "vercel_blob_rw_store_secret" });
    expect(fetchMock).toHaveBeenCalledWith(LATEST_URL);
    const [, keyParts, options] = cache.unstable_cache.mock.calls[0] as unknown as [unknown, string[], { revalidate: number }];
    expect(options.revalidate).toBe(LATEST_RELEASE_REVALIDATE_SECONDS);
    expect(keyParts.join(" ")).not.toContain("secret");
  });

  it("answers 'none' when the store is not set up, without asking it anything", async () => {
    for (const token of [undefined, "", "  "]) {
      env.BLOB_READ_WRITE_TOKEN = token;
      expect(await getLatestAndroidRelease()).toEqual({ status: "none" });
    }
    expect(blob.head).not.toHaveBeenCalled();
  });

  it("answers 'none' while nothing is published", async () => {
    blob.head.mockRejectedValue(new blob.BlobNotFoundError("not found"));
    expect(await getLatestAndroidRelease()).toEqual({ status: "none" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    blob.head.mockResolvedValue({ url: LATEST_URL });
    expect(await getLatestAndroidRelease()).toEqual({ status: "none" });
  });

  it("answers 'none' for a complete file that is not a valid release (logged)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ...published, apkUrl: "https://evil.example/android/x.apk" })));
    expect(await getLatestAndroidRelease()).toEqual({ status: "none" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 200 })));
    expect(await getLatestAndroidRelease()).toEqual({ status: "none" });
    expect(console.error).toHaveBeenCalledTimes(2);
  });

  it("answers 'unavailable', never 'none', when the store or the network fails (and the failure is not cached)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    expect(await getLatestAndroidRelease()).toEqual({ status: "unavailable" });
    // The connection cut while the body is read
    const cut = new Response(new ReadableStream({ pull: (controller) => controller.error(new TypeError("terminated")) }));
    vi.stubGlobal("fetch", vi.fn(async () => cut));
    expect(await getLatestAndroidRelease()).toEqual({ status: "unavailable" });
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("fetch failed"))));
    expect(await getLatestAndroidRelease()).toEqual({ status: "unavailable" });
    blob.head.mockRejectedValue(new Error("network down"));
    expect(await getLatestAndroidRelease()).toEqual({ status: "unavailable" });
  });
});
