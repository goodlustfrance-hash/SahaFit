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
 * No string anywhere (columns or JSON, keys included) may hold text PostgreSQL refuses to store (U+0000, unpaired
 * surrogates): such a run could never be written, so it is rejected as invalid instead of failing the request.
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

/** Request header naming the account the client sends as: the server answers 409 when its session is another one. */
export const RUN_SYNC_OWNER_HEADER = "X-Run-Owner";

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
// Text PostgreSQL cannot store
// ---------------------------------------------------------------------------------------------------------------

/** Fast pre-check for surrogates (no lookbehind: older Safari versions cannot parse it). */
const SURROGATES = /[\ud800-\udfff]/;

/**
 * True when PostgreSQL cannot store the string: U+0000 is refused in TEXT columns (22021) and in jsonb (22P05),
 * and jsonb refuses an unpaired UTF-16 surrogate (e.g. an emoji cut in half by a length limit).
 */
export function hasUnstorableText(value: string): boolean {
  if (!value.includes("\u0000") && !SURROGATES.test(value)) return false;
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code === 0) return true;
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      index++;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

/** Removes U+0000 and replaces an unpaired surrogate by U+FFFD, so that the text can be stored. */
export function toStorableText(value: string): string {
  if (!hasUnstorableText(value)) return value;
  let result = "";
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code === 0) continue;
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        result += value[index] + value[index + 1];
        index++;
      } else {
        result += "\ufffd";
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      result += "\ufffd";
    } else {
      result += value[index];
    }
  }
  return result;
}

/**
 * Path (relative to `value`) of the first string or object key PostgreSQL cannot store, or null. Iterative, so
 * that a deeply nested JSON value from a request cannot exhaust the stack.
 */
export function findUnstorableText(value: unknown): Array<string | number> | null {
  interface Node {
    value: unknown;
    parent: Node | null;
    key: string | number;
  }
  // Paths are rebuilt only for the value found (copying them at each level would be quadratic in the depth)
  const pathOf = (node: Node) => {
    const path: Array<string | number> = [];
    for (let current: Node | null = node; current?.parent; current = current.parent) path.push(current.key);
    return path.reverse();
  };
  const stack: Node[] = [{ value, parent: null, key: "" }];
  while (stack.length > 0) {
    const node = stack.pop() as Node;
    const current = node.value;
    if (typeof current === "string") {
      if (hasUnstorableText(current)) return pathOf(node);
    } else if (Array.isArray(current)) {
      current.forEach((item, index) => stack.push({ value: item, parent: node, key: index }));
    } else if (current !== null && typeof current === "object") {
      for (const [key, item] of Object.entries(current)) {
        if (hasUnstorableText(key)) return pathOf(node);
        stack.push({ value: item, parent: node, key });
      }
    }
  }
  return null;
}

const UNSTORABLE_TEXT_MESSAGE = "Contains text that cannot be stored (U+0000 or an unpaired surrogate)";

/** The string schema, refined to text PostgreSQL can store. */
const storable = (schema: z.ZodString) => schema.refine((value) => !hasUnstorableText(value), { message: UNSTORABLE_TEXT_MESSAGE });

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
    algorithmVersion: storable(z.string().min(1).max(64)),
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

const nullableText = (max: number) => storable(z.string().max(max)).nullable();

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
    algorithmVersion: storable(z.string().min(1).max(64)),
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
    // The JSON kept as it came (unknown keys of config and summary, event data) is stored in jsonb columns
    const jsonParts: Array<{ value: unknown; path: Array<string | number> }> = [
      { value: payload.config, path: ["config"] },
      { value: payload.summary, path: ["summary"] },
      ...payload.events.map((event, index) => ({ value: event.data, path: ["events", index, "data"] })),
    ];
    for (const part of jsonParts) {
      const found = findUnstorableText(part.value);
      if (found) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [...part.path, ...found], message: UNSTORABLE_TEXT_MESSAGE });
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
