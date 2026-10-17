import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ BLOB_READ_WRITE_TOKEN: undefined as string | undefined }));
vi.mock("@/env", () => ({ env }));

import { sahafitBlobHost } from "./blob-store-host.server";

beforeEach(() => {
  env.BLOB_READ_WRITE_TOKEN = undefined;
});

describe("SahaFit's Blob store host", () => {
  it("is the public host of the store the read-write token belongs to", () => {
    env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_abc123xyz_s3cr3tS3cr3t";
    expect(sahafitBlobHost()).toBe("abc123xyz.public.blob.vercel-storage.com");
    env.BLOB_READ_WRITE_TOKEN = " vercel_blob_rw_AbC123xYz_s3cr3t\n";
    expect(sahafitBlobHost()).toBe("abc123xyz.public.blob.vercel-storage.com");
  });

  it("is none while the store is not set up, or with a token that is not a store's", () => {
    expect(sahafitBlobHost()).toBeNull();
    for (const token of [
      "",
      " ",
      "vercel_blob_rw__secret",
      "vercel_blob_client_abc123xyz_secret",
      "abc123xyz",
      "vercel_blob_rw_a.b_secret",
    ]) {
      env.BLOB_READ_WRITE_TOKEN = token;
      expect({ token, host: sahafitBlobHost() }).toEqual({ token, host: null });
    }
  });
});
