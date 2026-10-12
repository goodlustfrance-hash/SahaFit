import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ del: vi.fn(), token: "vercel_blob_rw_store_secret" as string | null }));

// The action client hands back the handler itself: the test calls it with the context the middleware would give
vi.mock("@/shared/api/safe-actions", () => {
  const client = { use: () => client, schema: () => client, action: (handler: unknown) => handler };
  return { ActionError: class ActionError extends Error {}, authenticatedActionClient: client };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@vercel/blob", () => ({ del: mocks.del }));
vi.mock("../lib/media-storage", () => ({ mediaStorageToken: () => mocks.token }));

import { deleteMediaAction } from "./delete-media.action";

type DeleteMedia = (args: { parsedInput: { url: string }; ctx: { user: { role: string } } }) => Promise<{ url: string }>;
const run = deleteMediaAction as unknown as DeleteMedia;
const asAdmin = (url: string) => run({ parsedInput: { url }, ctx: { user: { role: "admin" } } });

const STORE = "https://abc123xyz.public.blob.vercel-storage.com";

beforeEach(() => {
  mocks.del.mockReset().mockResolvedValue(undefined);
  mocks.token = "vercel_blob_rw_store_secret";
});

describe("deleteMediaAction", () => {
  it("deletes a media of the library", async () => {
    await expect(asAdmin(`${STORE}/exercises/jab.mp4`)).resolves.toEqual({ url: `${STORE}/exercises/jab.mp4` });
    expect(mocks.del).toHaveBeenCalledWith(`${STORE}/exercises/jab.mp4`, { token: "vercel_blob_rw_store_secret" });
  });

  it("never deletes the Android app's APKs nor android/latest.json, however the address is written", async () => {
    for (const url of [
      `${STORE}/android/latest.json`,
      `${STORE}/android/sahafit-1.2.0-7.apk`,
      `${STORE}//android/latest.json`,
      `${STORE}/%61ndroid/latest.json`,
    ]) {
      await expect(asAdmin(url)).rejects.toThrow("PROTECTED_FILE");
    }
    expect(mocks.del).not.toHaveBeenCalled();
  });

  it("is for the administrator only, and only for addresses of the store", async () => {
    await expect(run({ parsedInput: { url: `${STORE}/exercises/jab.mp4` }, ctx: { user: { role: "user" } } })).rejects.toThrow("FORBIDDEN");
    await expect(asAdmin("https://evil.example/android/latest.json")).rejects.toThrow("INVALID_URL");
    expect(mocks.del).not.toHaveBeenCalled();
  });
});
