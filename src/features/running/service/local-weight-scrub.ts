import { holdsWeight, withoutConfigWeight, withoutSummaryWeight } from "../sync/run-weight-scrub";

import type { RunRepository } from "../storage/run-repository";

/**
 * Health-data consent withdrawn: the copies of the body weight kept on THIS device go too (the server scrubs its
 * own copies in the profile action, see server/run-weight-privacy.ts; the rules are in sync/run-weight-scrub.ts).
 *
 * - Finished runs of the account: config.weightKg / weightSource and summary.calories.weightKg become null. The calorie
 *   estimate is kept, revisions are unchanged (nothing to upload: the server copy was scrubbed the same way).
 * - The profile weight cached for offline starts (meta profileWeight:<ownerId>) is forgotten, so a run started
 *   offline after the withdrawal gets no weight.
 * - A run still recording writes its config at every flush: it keeps the weight until its end and is scrubbed at the
 *   next check; its upload is stored without the weight anyway (the sync route drops it without consent).
 * RunBackgroundServices runs the check once per page and signed-in account, only when this device holds a weight of
 * that account, by reading the fitness profile (getFitnessProfileAction).
 */

/** Meta key of the last profile weight kept on this device (written by ui/setup/use-setup-data.ts). */
export const profileWeightMetaKey = (ownerId: string) => `profileWeight:${ownerId}`;

interface CachedWeight {
  weightKg: number | null;
  at: number;
}

const cachedWeightOf = async (repository: RunRepository, ownerId: string) => {
  const cached = await repository.getMeta<CachedWeight>(profileWeightMetaKey(ownerId));
  return cached && typeof cached.weightKg === "number" ? cached.weightKg : null;
};

/** True when this device keeps a weight of `ownerId`: in a finished run or as the cached profile weight. */
export async function deviceHoldsWeight(repository: RunRepository, ownerId: string): Promise<boolean> {
  if ((await cachedWeightOf(repository, ownerId)) !== null) return true;
  const headers = await repository.listSessions(ownerId);
  return headers.some((header) => header.status === "finished" && holdsWeight(header.config, header.summary));
}

/** Removes every copy of the weight of `ownerId` from this device (see the file header). Returns the runs changed. */
export async function scrubLocalRunWeight(repository: RunRepository, ownerId: string, now: number): Promise<number> {
  let changed = 0;
  for (const header of await repository.listSessions(ownerId)) {
    if (header.status !== "finished" || !holdsWeight(header.config, header.summary)) continue;
    let scrubbed = false;
    await repository.mutateSession(header.id, (current) => {
      if (current.status !== "finished" || !holdsWeight(current.config, current.summary)) return null;
      scrubbed = true;
      return { config: withoutConfigWeight(current.config), summary: withoutSummaryWeight(current.summary) };
    });
    if (scrubbed) changed++;
  }
  if ((await cachedWeightOf(repository, ownerId)) !== null) {
    await repository.setMeta<CachedWeight>(profileWeightMetaKey(ownerId), { weightKg: null, at: now });
  }
  return changed;
}

export interface WeightConsentCheckDeps {
  repository: RunRepository;
  /** The health-data consent of the signed-in account's profile; null when it cannot be read (offline, error). */
  readConsent(): Promise<boolean | null>;
  now(): number;
}

/**
 * Scrubs the local copies of the weight of `ownerId` when its profile says the consent is withdrawn. Reads the
 * profile only when the device holds such a weight; an unreadable profile changes nothing. Never throws.
 */
export async function scrubLocalWeightIfConsentWithdrawn(deps: WeightConsentCheckDeps, ownerId: string): Promise<number> {
  try {
    if (!(await deviceHoldsWeight(deps.repository, ownerId))) return 0;
    const consent = await deps.readConsent().catch(() => null);
    if (consent !== false) return 0;
    return await scrubLocalRunWeight(deps.repository, ownerId, deps.now());
  } catch {
    // Storage unavailable: the next page load checks again
    return 0;
  }
}
