import { createRunRepository } from "../storage/run-repository";

import type { RunRepository } from "../storage/run-repository";

/**
 * The one IndexedDB repository of the page, shared by the tracker, the sync client, the history and the recovery
 * banner. Created lazily: nothing touches IndexedDB before the first call (server rendering never calls it).
 */

let repository: RunRepository | null = null;

export function getRunRepository(): RunRepository {
  if (!repository) repository = createRunRepository();
  return repository;
}
