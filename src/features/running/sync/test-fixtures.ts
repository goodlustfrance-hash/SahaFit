import { RUN_ALGORITHM_VERSION } from "../model/types";
import { DEFAULT_RUN_SETTINGS } from "../model/config";

import type { RunConfig, RunSessionHeader, RunSummary } from "../model/types";
import type { RunFixTuple, RunSessionPayload } from "./run-sync.schema";

/** Test data shared by the storage, sync and server tests (deterministic, synthetic, no real person). */

export const T0 = Date.UTC(2026, 8, 20, 7, 0, 0);

/** Deterministic UUID v4-shaped ids. */
export const testUuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

export function makeConfig(overrides: Partial<RunConfig> = {}): RunConfig {
  return {
    mode: "free",
    goal: null,
    intervals: null,
    settings: { ...DEFAULT_RUN_SETTINGS },
    weightKg: 70,
    weightSource: "profile",
    stepLengthM: null,
    stepLengthSource: null,
    ...overrides,
  };
}

export function makeSummary(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    algorithmVersion: RUN_ALGORITHM_VERSION,
    status: "finished",
    pauseKind: null,
    startedAt: T0,
    endedAt: T0 + 1_800_000,
    elapsedMs: 1_800_000,
    activeMs: 1_800_000,
    pausedMs: 0,
    observedMs: 1_790_000,
    movingMs: 1_780_000,
    unobservedMs: 0,
    distanceM: 6_000.5,
    distanceSource: "gps",
    avgSpeedMps: 6_000.5 / 1_790,
    avgPaceSecPerKm: 1_790 / 6.0005,
    currentPaceSecPerKm: null,
    laps: [],
    segments: [],
    gaps: [],
    quality: {
      acceptedFixes: 1_790,
      rejected: {},
      medianAccuracyM: 5,
      gapCount: 0,
      unobservedMs: 0,
      coverage: 1_790 / 1_800,
      clockAdjustments: 0,
      hiddenCount: 0,
      flags: [],
    },
    calories: { status: "estimated", activeKcal: 350.25, reason: null, weightKg: 70, model: "compendium-2011-met-v1" },
    steps: { source: "none", status: "unavailable", count: null, cadenceSpm: null, coverage: 0 },
    elevation: { status: "unavailable", gainM: null, lossM: null },
    ...overrides,
  };
}

export function makeHeader(overrides: Partial<RunSessionHeader> = {}): RunSessionHeader {
  return {
    id: testUuid(1),
    ownerId: "user-a",
    status: "finished",
    config: makeConfig(),
    createdAt: T0 - 60_000,
    updatedAt: T0 + 1_800_000,
    summary: null,
    manualDistanceM: null,
    title: null,
    note: null,
    feeling: null,
    revision: 1,
    syncedRevision: 0,
    syncState: "pending",
    syncError: null,
    nextSeq: 0,
    lastRecordAt: T0,
    ...overrides,
  };
}

export function makeFixTuple(seq: number, overrides: Partial<Record<number, unknown>> = {}): RunFixTuple {
  const tuple: RunFixTuple = [seq, T0 + seq * 1_000, T0 + seq * 1_000 + 40, 48.85 + seq * 1e-5, 2.35, 5, null, null, 3, null, "accepted", 0];
  for (const [index, value] of Object.entries(overrides)) (tuple as unknown[])[Number(index)] = value;
  return tuple;
}

export function makePayload(overrides: Partial<RunSessionPayload> = {}): RunSessionPayload {
  return {
    id: testUuid(1),
    revision: 1,
    mode: "free",
    status: "finished",
    title: "Footing du matin",
    note: null,
    feeling: 4,
    config: makeConfig(),
    summary: makeSummary(),
    manualDistanceM: null,
    algorithmVersion: RUN_ALGORITHM_VERSION,
    clientCreatedAt: T0 - 60_000,
    clientUpdatedAt: T0 + 1_800_000,
    events: [
      { seq: 0, type: "start", at: T0 },
      { seq: 4, type: "finish", at: T0 + 1_800_000 },
    ],
    fixes: [makeFixTuple(1), makeFixTuple(2), makeFixTuple(3)],
    steps: [],
    ...overrides,
  };
}
