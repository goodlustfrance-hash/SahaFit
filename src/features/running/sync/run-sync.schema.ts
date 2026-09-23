import { z } from "zod";

import type {
  CalorieEstimate,
  FixStatus,
  RunConfig,
  RunEventData,
  RunEventType,
  RunMode,
  RunSummary,
  StepSource,
} from "../model/types";

/**
 * Wire format between the device and the server, shared by the sync client and the API (zod v3).
 *
 * Only finished runs are uploaded. A session travels with its raw log (events, GPS fixes, step samples) so the
 * server keeps everything needed to recompute the numbers, plus the summary computed on the device. Fixes are
 * compact tuples to keep a 5 h run around 1.5 MB of JSON (less than half of that gzipped).
 *
 * Validation is strict on everything that becomes a column or a coordinate (finite numbers, ranges, lengths);
 * the rest of the config and summary objects is kept as JSON (unknown keys pass through, nothing is dropped).
 */

export const RUN_SYNC_LIMITS = {
  maxSessionsPerRequest: 3,
  maxDeletionsPerRequest: 200,
  maxFixes: 50_000,
  maxEvents: 5_000,
  maxStepSamples: 50_000,
  maxTitleLength: 120,
  maxNoteLength: 2_000,
  /** Raw request body (Vercel functions accept 4.5 MB). */
  maxBodyBytes: 4 * 1024 * 1024,
  /** Body after gzip decoding. */
  maxDecodedBodyBytes: 24 * 1024 * 1024,
  /** Fixes per stored chunk row on the server. */
  fixesPerChunk: 1_000,
} as const;

/** Largest value of a Postgres INTEGER column (ms durations are stored there: about 24.8 days). */
export const INT32_MAX = 2_147_483_647;
/** Largest epoch ms that a JS Date accepts. */
const MAX_EPOCH_MS = 8.64e15;

/** Compile-time check that a list names every member of a union. */
type Exhaustive<Union, List extends readonly Union[]> = [Exclude<Union, List[number]>] extends [never] ? List : never;

export const RUN_MODES = ["free", "distance_goal", "duration_goal", "intervals", "treadmill"] as const;
const _runModes: Exhaustive<RunMode, typeof RUN_MODES> = RUN_MODES;

export const RUN_EVENT_TYPES = [
  "start",
  "pause",
  "resume",
  "auto_pause",
  "auto_resume",
  "lap",
  "hidden",
  "visible",
  "restore",
  "phase",
  "goal_reached",
  "finish",
] as const;
const _runEventTypes: Exhaustive<RunEventType, typeof RUN_EVENT_TYPES> = RUN_EVENT_TYPES;

export const FIX_STATUSES = [
  "accepted",
  "candidate",
  "paused",
  "invalid",
  "duplicate",
  "out_of_order",
  "stale",
  "inaccurate",
  "jump",
] as const;
const _fixStatuses: Exhaustive<FixStatus, typeof FIX_STATUSES> = FIX_STATUSES;

export const STEP_SOURCES = ["native", "motion", "distance_estimate", "none"] as const;
const _stepSources: Exhaustive<StepSource, typeof STEP_SOURCES> = STEP_SOURCES;

const DISTANCE_SOURCES = ["gps", "manual", "steps_estimate", "none"] as const;
const _distanceSources: Exhaustive<RunSummary["distanceSource"], typeof DISTANCE_SOURCES> = DISTANCE_SOURCES;
const CALORIE_STATUSES = ["estimated", "partial", "unavailable"] as const;
const _calorieStatuses: Exhaustive<CalorieEstimate["status"], typeof CALORIE_STATUSES> = CALORIE_STATUSES;

// ---------------------------------------------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------------------------------------------

const finite = () => z.number().finite();
const nonNegative = () => finite().min(0);
/** A duration or count stored in an INTEGER column (rounded to an integer by the server, never above INT32_MAX). */
const int32Value = () => nonNegative().max(INT32_MAX);
// Durations are stored as double precision (exact integers up to 2^53 ms): a run left paused for weeks still fits
const durationValue = () => nonNegative().max(1e12);
const epochMs = () => finite().min(0).max(MAX_EPOCH_MS);
const seqSchema = z.number().int().min(0).max(INT32_MAX);
const revisionSchema = z.number().int().min(1).max(INT32_MAX);
const uuidSchema = z.string().uuid();

export const runModeSchema = z.enum(RUN_MODES);

const intervalTargetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("time"), ms: finite().positive() }),
  z.object({ type: z.literal("distance"), meters: finite().positive() }),
]);

const runGoalSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("distance"), meters: finite().positive() }),
  z.object({ type: z.literal("duration"), ms: finite().positive() }),
]);

const intervalPlanSchema = z.object({
  warmup: intervalTargetSchema.nullable(),
  work: intervalTargetSchema,
  recovery: intervalTargetSchema,
  repeats: z.number().int().min(1).max(1_000),
  cooldown: intervalTargetSchema.nullable(),
});

const runSettingsSchema = z
  .object({
    autoPause: z.boolean(),
    autoLapMeters: finite().positive().nullable(),
    voice: z.boolean(),
    vibrate: z.boolean(),
    keepScreenOn: z.boolean(),
    countSteps: z.boolean(),
  })
  .passthrough();

export const runConfigSchema = z
  .object({
    mode: runModeSchema,
    goal: runGoalSchema.nullable(),
    intervals: intervalPlanSchema.nullable(),
    settings: runSettingsSchema,
    weightKg: finite().positive().max(500).nullable(),
    weightSource: z.literal("profile").nullable(),
    stepLengthM: finite().positive().max(3).nullable(),
    stepLengthSource: z.literal("calibration").nullable(),
  })
  .passthrough();

/**
 * The summary fields that become columns are validated (finite, >= 0, enums); laps, segments, gaps, quality...
 * are kept as JSON as the engine produced them, so that a quirk in a display-only value never blocks an upload.
 */
export const runSummarySchema = z
  .object({
    algorithmVersion: z.string().min(1).max(64),
    status: z.literal("finished"),
    startedAt: epochMs(),
    endedAt: epochMs().nullable(),
    elapsedMs: durationValue(),
    activeMs: durationValue(),
    observedMs: durationValue(),
    movingMs: durationValue().nullable(),
    distanceM: nonNegative(),
    distanceSource: z.enum(DISTANCE_SOURCES),
    avgPaceSecPerKm: nonNegative().nullable(),
    calories: z
      .object({
        status: z.enum(CALORIE_STATUSES),
        activeKcal: nonNegative().nullable(),
        weightKg: finite().positive().max(500).nullable(),
      })
      .passthrough(),
    steps: z
      .object({
        source: z.enum(STEP_SOURCES),
        count: int32Value().nullable(),
      })
      .passthrough(),
  })
  .passthrough();

const runEventDataSchema = z
  .object({
    lastSeenAt: epochMs().optional(),
    recovered: z.boolean().optional(),
    phaseIndex: z.number().int().min(0).optional(),
    since: epochMs().optional(),
  })
  .passthrough();

export const runEventPayloadSchema = z.object({
  seq: seqSchema,
  type: z.enum(RUN_EVENT_TYPES),
  at: epochMs(),
  data: runEventDataSchema.optional(),
});

/** [seq, timestamp, receivedAt, lat, lon, accuracy, altitude, altitudeAccuracy, speed, heading, status, segment] */
export const runFixTupleSchema = z.tuple([
  seqSchema,
  epochMs(),
  epochMs(),
  finite().min(-90).max(90),
  finite().min(-180).max(180),
  nonNegative().nullable(),
  finite().nullable(),
  nonNegative().nullable(),
  nonNegative().nullable(),
  finite().min(0).max(360).nullable(),
  z.enum(FIX_STATUSES),
  z.number().int().min(0).nullable(),
]);

/** [seq, at, total, source, baseline] */
export const runStepTupleSchema = z.tuple([seqSchema, epochMs(), nonNegative(), z.enum(STEP_SOURCES), z.boolean()]);

const nullableText = (max: number) => z.string().max(max).nullable();

export const runSessionPayloadSchema = z
  .object({
    id: uuidSchema,
    revision: revisionSchema,
    mode: runModeSchema,
    status: z.literal("finished"),
    title: nullableText(RUN_SYNC_LIMITS.maxTitleLength),
    note: nullableText(RUN_SYNC_LIMITS.maxNoteLength),
    feeling: z.number().int().min(1).max(5).nullable(),
    config: runConfigSchema,
    summary: runSummarySchema,
    manualDistanceM: nonNegative().nullable(),
    algorithmVersion: z.string().min(1).max(64),
    clientCreatedAt: epochMs(),
    clientUpdatedAt: epochMs(),
    events: z.array(runEventPayloadSchema).max(RUN_SYNC_LIMITS.maxEvents),
    fixes: z.array(runFixTupleSchema).max(RUN_SYNC_LIMITS.maxFixes),
    steps: z.array(runStepTupleSchema).max(RUN_SYNC_LIMITS.maxStepSamples),
  })
  .superRefine((payload, ctx) => {
    if (payload.config.mode !== payload.mode) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["config", "mode"], message: "Must equal mode" });
    }
    // One seq numbering is shared by every record kind of a run
    const seen = new Set<number>();
    const check = (seq: number, path: Array<string | number>) => {
      if (seen.has(seq)) ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: "Duplicate seq" });
      seen.add(seq);
    };
    payload.events.forEach((event, index) => check(event.seq, ["events", index, "seq"]));
    payload.fixes.forEach((fix, index) => check(fix[0], ["fixes", index, 0]));
    payload.steps.forEach((step, index) => check(step[0], ["steps", index, 0]));
  });

export const runSyncDeletionSchema = z.object({ id: uuidSchema, revision: revisionSchema });

export const runSyncRequestSchema = z.object({
  sessions: z.array(runSessionPayloadSchema).max(RUN_SYNC_LIMITS.maxSessionsPerRequest),
  deletions: z.array(runSyncDeletionSchema).max(RUN_SYNC_LIMITS.maxDeletionsPerRequest),
});

/**
 * What the server checks before looking at each session: the list sizes, ids and revisions. Each session is
 * then validated on its own, so that one invalid run gets an "invalid" result without blocking the others.
 */
export const runSyncEnvelopeSchema = z.object({
  sessions: z
    .array(z.object({ id: uuidSchema, revision: revisionSchema }).passthrough())
    .max(RUN_SYNC_LIMITS.maxSessionsPerRequest),
  deletions: z.array(runSyncDeletionSchema).max(RUN_SYNC_LIMITS.maxDeletionsPerRequest),
});

export const RUN_SYNC_RESULT_STATUSES = ["ok", "unchanged", "deleted", "not_found", "invalid"] as const;

export const runSyncIssueSchema = z.object({ path: z.string(), code: z.string() });

export const runSyncResultSchema = z.object({
  id: z.string(),
  kind: z.enum(["session", "deletion"]),
  status: z.enum(RUN_SYNC_RESULT_STATUSES),
  /** Revision stored on the server after the operation; null when the run is not visible to this account. */
  revision: z.number().int().nullable(),
  issues: z.array(runSyncIssueSchema).optional(),
});

export const runSyncResponseSchema = z.object({ results: z.array(runSyncResultSchema) });

// ---------------------------------------------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------------------------------------------

export type RunFixTuple = [
  seq: number,
  timestamp: number,
  receivedAt: number,
  lat: number,
  lon: number,
  accuracy: number | null,
  altitude: number | null,
  altitudeAccuracy: number | null,
  speed: number | null,
  heading: number | null,
  status: FixStatus,
  segment: number | null,
];

export type RunStepTuple = [seq: number, at: number, total: number, source: StepSource, baseline: boolean];

export interface RunEventPayload {
  seq: number;
  type: RunEventType;
  at: number;
  data?: RunEventData;
}

/** What the device sends for one finished run (built by buildSyncPayload). */
export interface RunSessionPayload {
  id: string;
  revision: number;
  mode: RunMode;
  status: "finished";
  title: string | null;
  note: string | null;
  feeling: number | null;
  config: RunConfig;
  summary: RunSummary;
  manualDistanceM: number | null;
  algorithmVersion: string;
  clientCreatedAt: number;
  clientUpdatedAt: number;
  events: RunEventPayload[];
  fixes: RunFixTuple[];
  steps: RunStepTuple[];
}

/** A session as validated by the server (config and summary may carry unknown keys). */
export type ParsedRunSessionPayload = z.infer<typeof runSessionPayloadSchema>;
export type RunSyncDeletion = z.infer<typeof runSyncDeletionSchema>;
export type RunSyncEnvelope = z.infer<typeof runSyncEnvelopeSchema>;
export type RunSyncResultStatus = (typeof RUN_SYNC_RESULT_STATUSES)[number];
export type RunSyncIssue = z.infer<typeof runSyncIssueSchema>;
export type RunSyncResult = z.infer<typeof runSyncResultSchema>;
export type RunSyncResponse = z.infer<typeof runSyncResponseSchema>;

export interface RunSyncRequest {
  sessions: RunSessionPayload[];
  deletions: RunSyncDeletion[];
}

/**
 * Zod issues reduced to their path and code: messages can quote received values, and a request must never echo
 * coordinates or personal data back (nor into logs).
 */
export function describeIssues(error: z.ZodError, max = 20): RunSyncIssue[] {
  return error.issues.slice(0, max).map((issue) => ({ path: issue.path.join("."), code: issue.code }));
}
