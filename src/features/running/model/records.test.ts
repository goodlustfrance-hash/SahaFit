import { describe, expect, it } from "vitest";

import { replay } from "./track-engine";
import { mergeRecords, samplePath, simpleRun, T0, testRunConfig, toFixes } from "./test-utils/synthetic-track";
import { bestEffort, personalRecords } from "./records";

import type { GapSummary, RawFix, RunSummary, TrackPoint } from "./types";
import type { PathPiece } from "./test-utils/synthetic-track";
import type { PersonalRecordRun } from "./records";

const line = (lengthM: number, speedMps: number): PathPiece => ({ kind: "line", lengthM, speedMps });
const run = (pieces: PathPiece[]) => replay(simpleRun(toFixes(samplePath(pieces))), testRunConfig());

describe("bestEffort", () => {
  it("finds 300 s for 1 km on a constant 12 km/h run", () => {
    const { track, summary } = run([line(3500, 12 / 3.6)]);
    const effort = bestEffort(track, summary.gaps, 1000);
    expect(effort).not.toBeNull();
    expect(Math.abs((effort?.durationMs ?? 0) - 300_000)).toBeLessThan(500);
  });

  it("locates the fastest kilometre inside a longer run, interpolating both ends", () => {
    const { track, summary } = run([line(1000, 3), line(1000, 4), line(1000, 3)]);
    const effort = bestEffort(track, summary.gaps, 1000);
    expect(Math.abs((effort?.durationMs ?? 0) - 250_000)).toBeLessThan(1500);
    expect(Math.abs((effort?.startActiveMs ?? 0) - 333_333)).toBeLessThan(3000);
    // A 1.5 km window must include slower metres
    const longer = bestEffort(track, summary.gaps, 1500);
    expect(Math.abs((longer?.durationMs ?? 0) - (250_000 + (500 / 3) * 1000))).toBeLessThan(1500);
  });

  it("may span a pause (active time only) but never a gap", () => {
    const fixes = toFixes(samplePath([line(600, 3), { kind: "stand", durationMs: 60_000 }, line(600, 3)]));
    const paused = replay(
      mergeRecords(fixes, [
        { type: "start", at: T0 },
        { type: "pause", at: T0 + 200_000 },
        { type: "resume", at: T0 + 260_000 },
        { type: "finish", at: fixes[fixes.length - 1].timestamp },
      ]),
      testRunConfig(),
    );
    const acrossPause = bestEffort(paused.track, paused.summary.gaps, 1000);
    expect(Math.abs((acrossPause?.durationMs ?? 0) - (1000 / 3) * 1000)).toBeLessThan(1500);

    const withGap = run([line(1200, 3)]);
    const silent = (fix: RawFix) => fix.timestamp > T0 + 200_000 && fix.timestamp < T0 + 230_000;
    const gapped = replay(simpleRun(toFixes(samplePath([line(1200, 3)])).filter((fix) => !silent(fix))), testRunConfig());
    expect(gapped.summary.gaps).toHaveLength(1);
    expect(bestEffort(gapped.track, gapped.summary.gaps, 1000)).toBeNull();
    expect(bestEffort(withGap.track, withGap.summary.gaps, 1000)).not.toBeNull();
  });

  it("returns null for a shorter run or an invalid distance", () => {
    const { track, summary } = run([line(900, 3)]);
    expect(bestEffort(track, summary.gaps, 1000)).toBeNull();
    expect(bestEffort(track, summary.gaps, 0)).toBeNull();
    expect(bestEffort(track, summary.gaps, Number.NaN)).toBeNull();
    expect(bestEffort([], [], 1000)).toBeNull();
  });

  it("interpolates exactly on a hand-made trace", () => {
    const point = (distanceM: number, activeMs: number, segment = 0): TrackPoint => ({
      seq: activeMs,
      t: T0 + activeMs,
      lat: 48.85,
      lon: 2.3,
      sLat: 48.85,
      sLon: 2.3,
      accuracy: 5,
      altitude: null,
      segment,
      distanceM,
      activeMs,
    });
    // 0-100 m in 50 s, 100-200 m in 20 s (fast), 200-300 m in 50 s
    const track = [point(0, 0), point(100, 50_000), point(200, 70_000), point(300, 120_000)];
    expect(bestEffort(track, [], 100)).toEqual({ durationMs: 20_000, startActiveMs: 50_000 });
    // 150 m: 100 m fast (20 s) + 50 m at 2 m/s (25 s)
    expect(bestEffort(track, [], 150)?.durationMs).toBeCloseTo(45_000, 6);
    const gaps: GapSummary[] = [{ from: T0 + 55_000, to: T0 + 65_000, reason: "signal_lost", straightLineM: null }];
    expect(bestEffort(track, gaps, 100)?.durationMs).toBe(50_000);
  });
});

describe("personalRecords", () => {
  const asRun = (id: string, result: ReturnType<typeof run>, verified = true): PersonalRecordRun => ({
    id,
    summary: result.summary,
    track: result.track,
    gaps: result.summary.gaps,
    verified,
  });

  it("keeps GPS records apart from manual distances and ignores unverified runs", () => {
    const easy = asRun("easy", run([line(6000, 3)]));
    const fast = asRun("fast", run([line(1500, 4)]));
    const unverified = asRun("cheat", run([line(1200, 8)]), false);
    const treadmill: PersonalRecordRun = {
      id: "treadmill",
      summary: { ...easy.summary, distanceM: 12_000, distanceSource: "manual", activeMs: 3_600_000 } as RunSummary,
      track: [],
      gaps: [],
      verified: true,
    };
    const records = personalRecords([easy, fast, unverified, treadmill]);
    expect(records.longest).toMatchObject({ runId: "easy", provenance: "gps" });
    expect(Math.abs((records.longest?.distanceM ?? 0) - 6000)).toBeLessThan(3);
    expect(records.manual.longest).toEqual({ runId: "treadmill", distanceM: 12_000, durationMs: 3_600_000, provenance: "manual" });
    expect(records.bestEfforts.map((effort) => [effort.distanceM, effort.runId])).toEqual([
      [1000, "fast"],
      [5000, "easy"],
    ]);
    expect(Math.abs(records.bestEfforts[0].paceSecPerKm - 250)).toBeLessThan(2);
  });

  it("returns empty records without runs", () => {
    expect(personalRecords([])).toEqual({ longest: null, bestEfforts: [], manual: { longest: null } });
  });
});
