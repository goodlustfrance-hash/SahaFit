import { describe, expect, it } from "vitest";

import { detailSyncHint } from "./sync-hint";

describe("detailSyncHint", () => {
  it("offers to save a guest run in the account when the viewer is signed in", () => {
    expect(detailSyncHint({ ownerId: null, syncState: "local" }, "user-a")).toBe("attach");
  });

  it("asks to sign in only when the viewer is signed out", () => {
    expect(detailSyncHint({ ownerId: null, syncState: "local" }, null)).toBe("sign_in");
  });

  it("explains the runs of the account that are not on the server yet", () => {
    expect(detailSyncHint({ ownerId: "user-a", syncState: "pending" }, "user-a")).toBe("pending");
    expect(detailSyncHint({ ownerId: "user-a", syncState: "error" }, "user-a")).toBe("error");
    expect(detailSyncHint({ ownerId: "user-a", syncState: "synced" }, "user-a")).toBeNull();
  });
});
