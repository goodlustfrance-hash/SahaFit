import { describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";

import { makeConfig, makeHeader, makeSummary, T0, testUuid } from "../sync/test-fixtures";
import { createRunRepository } from "../storage/run-repository";
import { deviceHoldsWeight, profileWeightMetaKey, scrubLocalRunWeight, scrubLocalWeightIfConsentWithdrawn } from "./local-weight-scrub";

const USER = "user-a";

async function deviceWithRuns() {
  const repository = createRunRepository(new IDBFactory());
  await repository.createSession(makeHeader({ id: testUuid(1), ownerId: USER, summary: makeSummary(), revision: 2, syncedRevision: 2, syncState: "synced" }));
  await repository.createSession(makeHeader({ id: testUuid(2), ownerId: USER, status: "recording", summary: null }));
  await repository.createSession(makeHeader({ id: testUuid(3), ownerId: "user-b", summary: makeSummary() }));
  await repository.createSession(
    makeHeader({ id: testUuid(4), ownerId: null, config: makeConfig({ weightKg: null, weightSource: null }), summary: makeSummary() }),
  );
  await repository.setMeta(profileWeightMetaKey(USER), { weightKg: 72, at: T0 });
  await repository.setMeta(profileWeightMetaKey("user-b"), { weightKg: 90, at: T0 });
  return repository;
}

describe("local weight scrub (health-data consent withdrawn)", () => {
  it("removes the weight from the finished runs and the cached profile weight of that account only", async () => {
    const repository = await deviceWithRuns();
    expect(await deviceHoldsWeight(repository, USER)).toBe(true);
    expect(await scrubLocalRunWeight(repository, USER, T0 + 1)).toBe(1);

    const run = await repository.getSession(testUuid(1));
    expect(run?.config).toMatchObject({ weightKg: null, weightSource: null });
    expect(run?.summary?.calories).toMatchObject({ weightKg: null, activeKcal: 350.25, status: "estimated" });
    // Nothing to upload: the server copy was scrubbed by the profile action
    expect(run).toMatchObject({ revision: 2, syncedRevision: 2, syncState: "synced" });
    expect(await repository.getMeta(profileWeightMetaKey(USER))).toEqual({ weightKg: null, at: T0 + 1 });
    expect(await repository.listOutbox()).toEqual([]);

    // The live run (its config is rewritten at every flush) and other accounts are left alone
    expect((await repository.getSession(testUuid(2)))?.config.weightKg).toBe(70);
    expect((await repository.getSession(testUuid(3)))?.config.weightKg).toBe(70);
    expect(await repository.getMeta(profileWeightMetaKey("user-b"))).toEqual({ weightKg: 90, at: T0 });

    // Idempotent
    expect(await deviceHoldsWeight(repository, USER)).toBe(false);
    expect(await scrubLocalRunWeight(repository, USER, T0 + 2)).toBe(0);
  });

  it("reads the profile only when the device holds a weight, and scrubs only on an explicit withdrawal", async () => {
    const repository = await deviceWithRuns();
    const readConsent = vi.fn(async () => true as boolean | null);
    const deps = { repository, readConsent, now: () => T0 + 5 };

    expect(await scrubLocalWeightIfConsentWithdrawn(deps, USER)).toBe(0);
    expect(readConsent).toHaveBeenCalledTimes(1);
    // Profile unreadable (offline): nothing changes
    readConsent.mockResolvedValueOnce(null);
    expect(await scrubLocalWeightIfConsentWithdrawn(deps, USER)).toBe(0);
    readConsent.mockRejectedValueOnce(new Error("offline"));
    expect(await scrubLocalWeightIfConsentWithdrawn(deps, USER)).toBe(0);
    expect((await repository.getSession(testUuid(1)))?.config.weightKg).toBe(70);

    readConsent.mockResolvedValueOnce(false);
    expect(await scrubLocalWeightIfConsentWithdrawn(deps, USER)).toBe(1);
    expect((await repository.getSession(testUuid(1)))?.config.weightKg).toBeNull();

    // Nothing left: the profile is not read again
    readConsent.mockClear();
    expect(await scrubLocalWeightIfConsentWithdrawn(deps, USER)).toBe(0);
    expect(readConsent).not.toHaveBeenCalled();
  });
});
