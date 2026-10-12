import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_store_secret" as string | undefined }));
const blob = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/env", () => ({ env }));
vi.mock("@vercel/blob", () => blob);

import { listStoredMedia } from "./media-storage";

const STORE = "https://abc123xyz.public.blob.vercel-storage.com";
const stored = (pathname: string, uploadedAt: string) => ({
  url: `${STORE}/${pathname}`,
  pathname,
  size: 1000,
  uploadedAt: new Date(uploadedAt),
});

beforeEach(() => {
  env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_store_secret";
  blob.list.mockReset();
});

describe("listStoredMedia", () => {
  it("lists the media newest first, never the Android app's APKs nor android/latest.json", async () => {
    blob.list
      .mockResolvedValueOnce({
        blobs: [
          stored("android/latest.json", "2026-10-12T08:31:00Z"),
          stored("android/sahafit-1.2.0-7.apk", "2026-10-12T08:30:00Z"),
          stored("exercises/jab-3Fq0123456789abcdefghij.mp4", "2026-10-10T10:00:00Z"),
        ],
        hasMore: true,
        cursor: "next",
      })
      .mockResolvedValueOnce({ blobs: [stored("library/android-logo.png", "2026-10-11T10:00:00Z")], hasMore: false });

    const { items, truncated } = await listStoredMedia();
    expect(items.map((item) => item.pathname)).toEqual(["library/android-logo.png", "exercises/jab-3Fq0123456789abcdefghij.mp4"]);
    expect(items[1]).toMatchObject({ name: "jab.mp4", folder: "exercises", kind: "video" });
    expect(truncated).toBe(false);
    expect(blob.list).toHaveBeenNthCalledWith(2, { token: "vercel_blob_rw_store_secret", cursor: "next", limit: 1000 });
  });

  it("lists nothing when the store is not set up", async () => {
    env.BLOB_READ_WRITE_TOKEN = " ";
    expect(await listStoredMedia()).toEqual({ items: [], truncated: false });
    expect(blob.list).not.toHaveBeenCalled();
  });
});
