import { describe, expect, it } from "vitest";

import {
  confirmedSessionUser,
  readCachedOwner,
  resolveRunningOwner,
  RUNNING_OWNER_STORAGE_KEY,
  SESSION_RETRY_MIN_MS,
  sessionRetryDue,
  shouldCacheOwner,
  writeCachedOwner,
} from "./running-owner";

const base = { mounted: true, sessionPending: false, sessionFailed: false, sessionUserId: null, waitOver: false, cachedOwnerId: undefined };

describe("resolveRunningOwner", () => {
  it("is unknown during the first render (server and client HTML match)", () => {
    expect(resolveRunningOwner({ ...base, mounted: false, sessionUserId: "user-a" })).toEqual({ known: false, ownerId: null, source: "unknown" });
  });

  it("uses the session as soon as it answers; an answer without a user is the only 'signed out'", () => {
    expect(resolveRunningOwner({ ...base, sessionUserId: "user-a" })).toEqual({ known: true, ownerId: "user-a", source: "session" });
    expect(resolveRunningOwner({ ...base, cachedOwnerId: "user-a" })).toEqual({ known: true, ownerId: null, source: "session" });
  });

  it("waits a little for a pending session, then never blocks: last account of the device, or guest", () => {
    const pending = { ...base, sessionPending: true };
    expect(resolveRunningOwner({ ...pending, cachedOwnerId: "user-a" }).known).toBe(false);
    expect(resolveRunningOwner({ ...pending, waitOver: true, cachedOwnerId: "user-a" })).toEqual({ known: true, ownerId: "user-a", source: "cached" });
    expect(resolveRunningOwner({ ...pending, waitOver: true, cachedOwnerId: null })).toEqual({ known: true, ownerId: null, source: "cached" });
    expect(resolveRunningOwner({ ...pending, waitOver: true })).toEqual({ known: true, ownerId: null, source: "fallback" });
  });

  it("never takes a failed session (5xx, 429, offline: BetterAuth gives data null + error) for a sign-out", () => {
    // BetterAuth 1.2.9 after an HTTP error or a network failure: isPending false, data null, error set
    const failed = { ...base, sessionFailed: true, sessionUserId: null };
    // The last confirmed account at once, without waiting
    expect(resolveRunningOwner({ ...failed, cachedOwnerId: "user-a" })).toEqual({ known: true, ownerId: "user-a", source: "cached" });
    // The last confirmed state was a sign-out: guest
    expect(resolveRunningOwner({ ...failed, cachedOwnerId: null })).toEqual({ known: true, ownerId: null, source: "cached" });
    // Nothing ever confirmed on this device: guest mode (the run can be attached to the account later)
    expect(resolveRunningOwner(failed)).toEqual({ known: true, ownerId: null, source: "fallback" });
    // A refetch after the failure is pending (data still null): still the cached account
    expect(resolveRunningOwner({ ...base, sessionPending: true, waitOver: true, cachedOwnerId: "user-a" }).ownerId).toBe("user-a");
  });

  it("only remembers an answered session: a failure or a pending request never overwrites the cached account", () => {
    expect(shouldCacheOwner({ mounted: true, sessionPending: false, sessionFailed: false })).toBe(true);
    expect(shouldCacheOwner({ mounted: true, sessionPending: false, sessionFailed: true })).toBe(false);
    expect(shouldCacheOwner({ mounted: true, sessionPending: true, sessionFailed: false })).toBe(false);
    expect(shouldCacheOwner({ mounted: false, sessionPending: false, sessionFailed: false })).toBe(false);
    // Without the flag (older callers), a settled session counts as answered
    expect(shouldCacheOwner({ mounted: true, sessionPending: false })).toBe(true);
  });
});

describe("sync account and session retries (app opened offline, 5xx)", () => {
  it("syncs only as an account the session confirmed; a failure never switches the sync account", () => {
    expect(confirmedSessionUser({ isPending: false, failed: false, userId: "user-a" })).toBe("user-a");
    expect(confirmedSessionUser({ isPending: false, failed: false, userId: null })).toBeNull();
    // BetterAuth after a failure: data null + error. Not "signed out": the sync account is left as it was
    expect(confirmedSessionUser({ isPending: false, failed: true, userId: null })).toBeUndefined();
    expect(confirmedSessionUser({ isPending: true, failed: false, userId: null })).toBeUndefined();
  });

  it("fetches a failed session again when it may succeed, never offline, at most every SESSION_RETRY_MIN_MS", () => {
    const base = { online: true, now: 100_000, lastRetryAt: 0, force: false };
    expect(sessionRetryDue(base)).toBe(true);
    expect(sessionRetryDue({ ...base, online: false })).toBe(false);
    expect(sessionRetryDue({ ...base, online: false, force: true })).toBe(false);
    expect(sessionRetryDue({ ...base, lastRetryAt: base.now - SESSION_RETRY_MIN_MS + 1 })).toBe(false);
    expect(sessionRetryDue({ ...base, lastRetryAt: base.now - SESSION_RETRY_MIN_MS })).toBe(true);
    // The network just came back ("online"): at once
    expect(sessionRetryDue({ ...base, lastRetryAt: base.now - 1, force: true })).toBe(true);
  });
});

describe("cached owner storage", () => {
  const memory = () => {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
      values,
    };
  };

  it("round-trips an account and a guest, and distinguishes 'never stored'", () => {
    const storage = memory();
    expect(readCachedOwner(storage)).toBeUndefined();
    writeCachedOwner(storage, "user-a");
    expect(readCachedOwner(storage)).toBe("user-a");
    writeCachedOwner(storage, null);
    expect(readCachedOwner(storage)).toBeNull();
  });

  it("keeps the account through a failed session, as the hook does (write only when answered)", () => {
    const storage = memory();
    const step = (session: { sessionPending: boolean; sessionFailed: boolean; sessionUserId: string | null }) => {
      const inputs = { mounted: true, waitOver: true, ...session };
      if (shouldCacheOwner(inputs)) writeCachedOwner(storage, session.sessionUserId);
      return resolveRunningOwner({ ...inputs, cachedOwnerId: readCachedOwner(storage) });
    };
    expect(step({ sessionPending: false, sessionFailed: false, sessionUserId: "user-a" }).ownerId).toBe("user-a");
    // get-session answers 503 later (or the app is reopened offline)
    expect(step({ sessionPending: false, sessionFailed: true, sessionUserId: null })).toEqual({ known: true, ownerId: "user-a", source: "cached" });
    expect(readCachedOwner(storage)).toBe("user-a");
    // A real sign-out is an answer
    expect(step({ sessionPending: false, sessionFailed: false, sessionUserId: null })).toEqual({ known: true, ownerId: null, source: "session" });
    expect(readCachedOwner(storage)).toBeNull();
  });

  it("treats broken or unavailable storage as never stored", () => {
    const storage = memory();
    storage.values.set(RUNNING_OWNER_STORAGE_KEY, "{not json");
    expect(readCachedOwner(storage)).toBeUndefined();
    expect(readCachedOwner(null)).toBeUndefined();
    const throwing = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(readCachedOwner(throwing)).toBeUndefined();
    expect(() => writeCachedOwner(throwing, "user-a")).not.toThrow();
  });
});
