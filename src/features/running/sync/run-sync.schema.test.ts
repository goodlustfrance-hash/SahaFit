import { describe, expect, it } from "vitest";

import { makeFixTuple, makePayload, makeSummary, T0, testUuid } from "./test-fixtures";
import {
  describeIssues,
  findUnstorableText,
  hasUnstorableText,
  RUN_SYNC_LIMITS,
  runSessionPayloadSchema,
  runSyncEnvelopeSchema,
  runSyncRequestSchema,
  runSyncResponseSchema,
  toStorableText,
} from "./run-sync.schema";

const parse = (value: unknown) => runSessionPayloadSchema.safeParse(value);
const withFix = (index: number, value: unknown) => makePayload({ fixes: [makeFixTuple(1, { [index]: value })] });

describe("runSessionPayloadSchema", () => {
  it("accepts a valid finished run and keeps the summary and config fields it does not check", () => {
    const summary = makeSummary({
      laps: [
        { index: 0, kind: "auto", startActiveMs: 0, endActiveMs: 300_000, durationMs: 300_000, distanceM: 1000, paceSecPerKm: 300, complete: true },
      ],
    });
    const result = parse(makePayload({ summary, config: { ...makePayload().config, extra: "kept" } as never }));
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.summary.laps).toEqual(summary.laps);
    expect(result.data.summary.quality).toEqual(summary.quality);
    expect((result.data.config as Record<string, unknown>).extra).toBe("kept");
  });

  it("accepts null optional fix values and a speed of 0", () => {
    expect(parse(withFix(5, null)).success).toBe(true);
    expect(parse(withFix(8, 0)).success).toBe(true);
    expect(parse(makePayload({ fixes: [makeFixTuple(1, { 6: -12.5, 9: 359.9, 11: null, 10: "jump" })] })).success).toBe(true);
  });

  it.each([
    ["NaN latitude", 3, Number.NaN],
    ["latitude 91", 3, 91],
    ["longitude -181", 4, -181],
    ["infinite longitude", 4, Number.POSITIVE_INFINITY],
    ["negative accuracy", 5, -1],
    ["negative speed", 8, -0.5],
    ["heading 400", 9, 400],
    ["unknown status", 10, "teleported"],
    ["fractional seq", 0, 1.5],
    ["negative timestamp", 1, -5],
  ])("rejects a fix with %s", (_label, index, value) => {
    expect(parse(withFix(index, value)).success).toBe(false);
  });

  it("rejects summary column values that are negative, not finite or too large for their column", () => {
    expect(parse(makePayload({ summary: makeSummary({ distanceM: -1 }) })).success).toBe(false);
    expect(parse(makePayload({ summary: makeSummary({ activeMs: Number.NaN }) })).success).toBe(false);
    expect(parse(makePayload({ summary: makeSummary({ avgPaceSecPerKm: Number.POSITIVE_INFINITY }) })).success).toBe(false);
    // Durations are double precision columns: a run left paused for a month still fits, absurd values do not
    expect(parse(makePayload({ summary: makeSummary({ elapsedMs: 2_147_483_648 }) })).success).toBe(true);
    expect(parse(makePayload({ summary: makeSummary({ elapsedMs: 2e12 }) })).success).toBe(false);
    expect(parse(makePayload({ summary: makeSummary({ steps: { source: "motion", status: "estimated", count: 2_147_483_648, cadenceSpm: null, coverage: 1 } }) })).success).toBe(false);
    expect(parse(makePayload({ summary: makeSummary({ status: "recording" }) })).success).toBe(false);
    expect(parse(makePayload({ summary: makeSummary({ startedAt: null }) })).success).toBe(false);
    const calories = { ...makeSummary().calories, activeKcal: -3 };
    expect(parse(makePayload({ summary: makeSummary({ calories }) })).success).toBe(false);
    expect(parse(makePayload({ summary: makeSummary({ avgPaceSecPerKm: null, movingMs: null }) })).success).toBe(true);
  });

  it("enforces text lengths, feeling range, id format, revision and the mode of the config", () => {
    expect(parse(makePayload({ title: "x".repeat(120) })).success).toBe(true);
    expect(parse(makePayload({ title: "x".repeat(121) })).success).toBe(false);
    expect(parse(makePayload({ note: "x".repeat(2_001) })).success).toBe(false);
    expect(parse(makePayload({ feeling: 0 })).success).toBe(false);
    expect(parse(makePayload({ feeling: 6 })).success).toBe(false);
    expect(parse(makePayload({ id: "not-a-uuid" })).success).toBe(false);
    expect(parse(makePayload({ revision: 0 })).success).toBe(false);
    expect(parse(makePayload({ mode: "treadmill" })).success).toBe(false);
  });

  it("rejects duplicate seq values across record kinds", () => {
    const payload = makePayload({ events: [{ seq: 1, type: "start", at: 1 }] });
    const result = parse(payload);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(describeIssues(result.error)).toContainEqual({ path: "fixes.0.0", code: "custom" });
  });

  it("limits the number of fixes and events", () => {
    const fixes = Array.from({ length: RUN_SYNC_LIMITS.maxFixes + 1 }, (_, index) => makeFixTuple(index + 10));
    expect(parse(makePayload({ fixes })).success).toBe(false);
    const events = Array.from({ length: RUN_SYNC_LIMITS.maxEvents + 1 }, (_, index) => ({ seq: index + 100_000, type: "lap" as const, at: 1 }));
    expect(parse(makePayload({ events })).success).toBe(false);
  });

  it("validates 50 000 fixes in a reasonable time", () => {
    const fixes = Array.from({ length: RUN_SYNC_LIMITS.maxFixes }, (_, index) => makeFixTuple(index + 10));
    const started = performance.now();
    expect(parse(makePayload({ fixes })).success).toBe(true);
    expect(performance.now() - started).toBeLessThan(5_000);
  });

  it("describes issues without echoing received values", () => {
    const result = parse(makePayload({ fixes: [makeFixTuple(1, { 3: 123.456789 })], title: "x".repeat(200) }));
    expect(result.success).toBe(false);
    if (result.success) return;
    const text = JSON.stringify(describeIssues(result.error));
    expect(text).not.toContain("123.456789");
    expect(text).toContain("fixes.0.3");
  });
});

describe("text PostgreSQL cannot store", () => {
  const NUL = "\u0000";
  const LONE_HIGH = "\ud83c";
  const LONE_LOW = "\udfc3";
  const RUNNER = "\ud83c\udfc3";

  it("finds U+0000 and unpaired surrogates, and nothing else", () => {
    expect(hasUnstorableText(`Sortie${NUL}`)).toBe(true);
    expect(hasUnstorableText(`Course ${LONE_HIGH}`)).toBe(true);
    expect(hasUnstorableText(`${LONE_LOW} Course`)).toBe(true);
    expect(hasUnstorableText(`${LONE_HIGH}${RUNNER}`)).toBe(true);
    expect(hasUnstorableText(`Course ${RUNNER} à l'aube\t\n`)).toBe(false);
    expect(hasUnstorableText("")).toBe(false);
  });

  it("makes a text storable: U+0000 removed, an unpaired surrogate replaced, a pair kept", () => {
    expect(toStorableText(`So${NUL}rtie${NUL}`)).toBe("Sortie");
    expect(toStorableText(`Course ${RUNNER}${LONE_HIGH}`)).toBe(`Course ${RUNNER}\ufffd`);
    expect(toStorableText(`${LONE_LOW}x`)).toBe("\ufffdx");
    const plain = "Footing du matin";
    expect(toStorableText(plain)).toBe(plain);
  });

  it("finds the path of a bad string or key in nested JSON", () => {
    expect(findUnstorableText({ a: [1, "ok", { b: `x${NUL}` }] })).toEqual(["a", 2, "b"]);
    expect(findUnstorableText({ a: { [`k${NUL}`]: 1 } })).toEqual(["a"]);
    expect(findUnstorableText({ a: [RUNNER, null, 3, true] })).toBeNull();
    expect(findUnstorableText(`${NUL}`)).toEqual([]);
    // Deep nesting does not exhaust the stack
    let deep: unknown = `x${NUL}`;
    for (let level = 0; level < 100_000; level++) deep = [deep];
    expect(findUnstorableText(deep)).toHaveLength(100_000);
  });

  it("rejects a run holding such text in a column or in the JSON kept as it came, at the path of the value", () => {
    const issuesOf = (value: unknown) => {
      const result = parse(value);
      return result.success ? [] : describeIssues(result.error).map((issue) => issue.path);
    };
    const summary = makeSummary();
    const config = makePayload().config;
    expect(issuesOf(makePayload({ title: `Sortie${NUL}` }))).toEqual(["title"]);
    expect(issuesOf(makePayload({ note: `genou ${LONE_HIGH}` }))).toEqual(["note"]);
    expect(issuesOf(makePayload({ algorithmVersion: `v1${NUL}` }))).toEqual(["algorithmVersion"]);
    expect(issuesOf(makePayload({ config: { ...config, device: `x${NUL}` } as never }))).toEqual(["config.device"]);
    expect(issuesOf(makePayload({ summary: { ...summary, quality: { ...summary.quality, flags: [`p${NUL}`] } } as never }))).toEqual([
      "summary.quality.flags.0",
    ]);
    expect(issuesOf(makePayload({ events: [{ seq: 0, type: "start", at: T0, data: { note: `a${NUL}` } as never }] }))).toEqual([
      "events.0.data.note",
    ]);
    // A real emoji is fine
    expect(parse(makePayload({ title: `Course ${RUNNER}`, note: `Au stade ${RUNNER}` })).success).toBe(true);
  });
});

describe("request, envelope and response", () => {
  it("limits sessions to 3 and deletions to 200 per request", () => {
    const deletion = (n: number) => ({ id: testUuid(n), revision: 2 });
    expect(runSyncRequestSchema.safeParse({ sessions: [makePayload()], deletions: [deletion(1)] }).success).toBe(true);
    const fourSessions = Array.from({ length: 4 }, () => ({ id: testUuid(1), revision: 1 }));
    expect(runSyncEnvelopeSchema.safeParse({ sessions: fourSessions, deletions: [] }).success).toBe(false);
    const manyDeletions = Array.from({ length: 201 }, (_, n) => deletion(n));
    expect(runSyncEnvelopeSchema.safeParse({ sessions: [], deletions: manyDeletions }).success).toBe(false);
    expect(runSyncEnvelopeSchema.safeParse({ sessions: [], deletions: [{ id: "x", revision: 1 }] }).success).toBe(false);
  });

  it("lets the envelope through with an invalid session body, so that the session gets its own result", () => {
    const envelope = runSyncEnvelopeSchema.safeParse({ sessions: [{ id: testUuid(1), revision: 3, fixes: "broken" }], deletions: [] });
    expect(envelope.success).toBe(true);
  });

  it("parses server responses", () => {
    const response = { results: [{ id: testUuid(1), kind: "session", status: "ok", revision: 2 }] };
    expect(runSyncResponseSchema.parse(response)).toEqual(response);
    expect(runSyncResponseSchema.safeParse({ results: [{ id: "x", kind: "session", status: "weird", revision: 1 }] }).success).toBe(false);
  });
});
