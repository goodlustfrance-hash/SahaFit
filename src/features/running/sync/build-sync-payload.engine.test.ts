import { describe, expect, it } from "vitest";

import { replay } from "../model/track-engine";
import { createRunLog, samplePath, T0, testRunConfig, toFixes } from "../model/test-utils/synthetic-track";
import { makeHeader } from "./test-fixtures";
import { runSessionPayloadSchema } from "./run-sync.schema";
import { buildSyncPayload, RunSyncBuildError } from "./build-sync-payload";

import type { RunRecord } from "../model/types";
import type { RunSessionPayload } from "./run-sync.schema";

/** The log carried by a payload, as the server, another device or an export reader gets it back. */
function payloadToRecords(payload: RunSessionPayload): RunRecord[] {
  const records: RunRecord[] = [];
  for (const e of payload.events) records.push({ kind: "event", seq: e.seq, type: e.type, at: e.at, ...(e.data ? { data: e.data } : {}) });
  for (const f of payload.fixes) {
    records.push({
      kind: "fix",
      seq: f[0],
      timestamp: f[1],
      receivedAt: f[2],
      lat: f[3],
      lon: f[4],
      accuracy: f[5],
      altitude: f[6],
      altitudeAccuracy: f[7],
      speed: f[8],
      heading: f[9],
    });
  }
  for (const s of payload.steps) records.push({ kind: "steps", seq: s[0], at: s[1], total: s[2], source: s[3], baseline: s[4] });
  return records;
}

const config = testRunConfig();
const run600m = () => toFixes(samplePath([{ kind: "line", lengthM: 600, speedMps: 3 }]));

describe("buildSyncPayload with the real engine", () => {
  it("a run replayed from its own payload gives the same summary", () => {
    const fixes = run600m();
    const log = createRunLog(0);
    log.event("start", T0);
    log.fixes(fixes);
    log.event("finish", fixes[fixes.length - 1].receivedAt);
    const payload = buildSyncPayload(makeHeader({ config }), log.records);
    expect(runSessionPayloadSchema.safeParse(payload).success).toBe(true);
    expect(replay(payloadToRecords(payload), config, { manualDistanceM: null }).summary).toEqual(payload.summary);
  });

  it("never leaves out a fix the engine accepted, even when its accuracy is missing (undefined)", () => {
    const fixes = run600m().map((fix) => ({ ...fix, accuracy: undefined as unknown as null }));
    const log = createRunLog(0);
    log.event("start", T0);
    log.fixes(fixes);
    log.event("finish", fixes[fixes.length - 1].receivedAt);
    const payload = buildSyncPayload(makeHeader({ config }), log.records);
    expect(payload.summary.distanceM).toBeGreaterThan(500);
    expect(payload.fixes.filter((tuple) => tuple[10] === "accepted").length).toBe(payload.summary.quality.acceptedFixes);
    expect(payload.fixes.every((tuple) => tuple[5] === null)).toBe(true);
  });

  it("refuses with a typed error a finished log that has no start event", () => {
    const log = createRunLog(0);
    log.event("finish", T0);
    expect(() => buildSyncPayload(makeHeader({ config }), log.records)).toThrow(RunSyncBuildError);
    try {
      buildSyncPayload(makeHeader({ config }), log.records);
    } catch (error) {
      expect((error as RunSyncBuildError).code).toBe("not_started");
    }
  });
});
