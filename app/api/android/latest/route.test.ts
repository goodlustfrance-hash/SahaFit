import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getLatestAndroidRelease: vi.fn() }));
vi.mock("@/features/android-app/server/latest-release.server", () => mocks);

import { GET } from "./route";

const release = {
  versionCode: 7,
  versionName: "1.2.0",
  minVersionCode: 5,
  apkUrl: "https://abc123xyz.public.blob.vercel-storage.com/android/sahafit-1.2.0-7.apk",
  sha256: "d".repeat(64),
  size: 20_000_000,
  certSha256: Array(32).fill("EE").join(":"),
  publishedAt: "2026-10-12T08:30:00.000Z",
};

beforeEach(() => {
  mocks.getLatestAndroidRelease.mockReset();
});

describe("/api/android/latest", () => {
  it("answers the published release, kept 5 minutes by the CDN", async () => {
    mocks.getLatestAndroidRelease.mockResolvedValue({ status: "published", release });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(release);
    expect(response.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300");
  });

  it("answers 404 while nothing is published, cached a minute only", async () => {
    mocks.getLatestAndroidRelease.mockResolvedValue({ status: "none" });
    const response = await GET();
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_published" });
    expect(response.headers.get("cache-control")).toBe("public, max-age=60, s-maxage=60");
  });

  it("answers 503, never cached, when the store cannot be read this time (not 'nothing published')", async () => {
    mocks.getLatestAndroidRelease.mockResolvedValue({ status: "unavailable" });
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("retry-after")).toBe("60");
  });
});
