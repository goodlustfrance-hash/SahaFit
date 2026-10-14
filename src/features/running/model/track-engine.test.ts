import { describe, expect, it } from "vitest";

import { RUN_ALGORITHM_VERSION } from "./types";
import { createRunEngine, replay } from "./track-engine";
import {
  addNoise,
  createPrng,
  createRunLog,
  mergeRecords,
  samplePath,
  simpleRun,
  T0,
  testRunConfig,
  toFixes,
} from "./test-utils/synthetic-track";
import { activeKcal, metForSpeed } from "./calories";

import type { RawFix, RunFixRecord, RunRecord, RunSummary } from "./types";
import type { PathPiece } from "./test-utils/synthetic-track";

const MIN = 60_000;
const kmh = (value: number) => value / 3.6;

/** Clean fixes (no noise) along a path, 1 Hz, accuracy 5 m. */
const cleanFixes = (pieces: PathPiece[], startTime = T0) => toFixes(samplePath(pieces, { startTime }));
const line = (lengthM: number, speedMps: number): PathPiece => ({ kind: "line", lengthM, speedMps });

const fixRecords = (records: RunRecord[]) => records.filter((record): record is RunFixRecord => record.kind === "fix");

const METRES_PER_DEGREE = 111_195;
const shiftEast = (fix: RawFix, metres: number): RawFix => ({
  ...fix,
  lon: fix.lon + metres / (METRES_PER_DEGREE * Math.cos((fix.lat * Math.PI) / 180)),
});
const shiftNorth = (fix: RawFix, metres: number): RawFix => ({ ...fix, lat: fix.lat + metres / METRES_PER_DEGREE });
/** A still fix at a given second of the run. */
const stillFix = (second: number, patch: Partial<RawFix> = {}): RawFix => ({
  timestamp: T0 + second * 1000,
  receivedAt: T0 + second * 1000,
  lat: 48.85,
  lon: 2.3,
  accuracy: 10,
  altitude: null,
  altitudeAccuracy: null,
  speed: 0,
  heading: null,
  ...patch,
});

describe("pace and time", () => {
  it("1 000 m in 300 s gives 300 s/km (5:00) and 12 km/h", () => {
    const { summary } = replay(simpleRun(cleanFixes([line(1000, 1000 / 300)])), testRunConfig());
    expect(summary.distanceM).toBeGreaterThan(999);
    expect(summary.distanceM).toBeLessThan(1001);
    expect(summary.observedMs).toBe(300_000);
    expect(summary.avgPaceSecPerKm).toBeCloseTo(300, 0);
    expect(summary.avgSpeedMps).toBeCloseTo(3.333, 2);
    expect((summary.avgSpeedMps ?? 0) * 3.6).toBeCloseTo(12, 1);
    expect(summary.elapsedMs).toBe(300_000);
    expect(summary.status).toBe("finished");
  });

  it("2 km in 10 min active with a 2 min pause: 300 s/km, elapsed 12 min, active 10 min", () => {
    // Runs 1 km, stands 2 min (paused), runs 1 km
    const fixes = cleanFixes([line(1000, 1000 / 300), { kind: "stand", durationMs: 2 * MIN }, line(1000, 1000 / 300)]);
    const records = mergeRecords(fixes, [
      { type: "start", at: T0 },
      { type: "pause", at: T0 + 5 * MIN },
      { type: "resume", at: T0 + 7 * MIN },
      { type: "finish", at: T0 + 12 * MIN },
    ]);
    const { summary, statuses } = replay(records, testRunConfig());
    expect(summary.elapsedMs).toBe(12 * MIN);
    expect(summary.activeMs).toBe(10 * MIN);
    expect(summary.pausedMs).toBe(2 * MIN);
    expect(summary.observedMs).toBe(10 * MIN);
    expect(Math.abs(summary.distanceM - 2000)).toBeLessThan(2);
    expect(summary.avgPaceSecPerKm).toBeCloseTo(300, -0.5);
    expect(summary.segments).toHaveLength(2);
    expect(summary.segments[0].endReason).toBe("pause");
    expect(summary.gaps).toHaveLength(0);
    // The fixes received during the pause are "paused"
    const paused = fixRecords(records).filter((fix) => fix.timestamp > T0 + 5 * MIN && fix.timestamp < T0 + 7 * MIN);
    expect(paused.length).toBeGreaterThan(100);
    for (const fix of paused) expect(statuses.get(fix.seq)).toBe("paused");
  });
});

describe("fix validation", () => {
  it("a single fix 1 km away that comes back adds no distance and is a jump", () => {
    const fixes = cleanFixes([line(600, 3)]);
    const baseline = replay(simpleRun(fixes), testRunConfig()).summary.distanceM;
    const jumped = fixes.map((fix, index) => (index === 100 ? shiftNorth(fix, 1000) : fix));
    const records = simpleRun(jumped);
    const { summary, statuses } = replay(records, testRunConfig());
    const jumpSeq = fixRecords(records)[100].seq;
    expect(statuses.get(jumpSeq)).toBe("jump");
    expect(Math.abs(summary.distanceM - baseline)).toBeLessThan(0.5);
    expect(summary.segments).toHaveLength(1);
    expect(summary.gaps).toHaveLength(0);
    expect(summary.quality.rejected.jump).toBe(1);
  });

  it("duplicates (same record twice, or same timestamp) never double the distance", () => {
    const fixes = cleanFixes([line(600, 3)]);
    const records = simpleRun(fixes);
    const baseline = replay(records, testRunConfig()).summary;

    // Same records applied twice to the live engine
    const engine = createRunEngine(testRunConfig());
    for (const record of records) {
      engine.apply(record);
      engine.apply(record);
    }
    expect(engine.summary(T0).distanceM).toBe(baseline.distanceM);
    expect(engine.summary(T0).quality.acceptedFixes).toBe(baseline.quality.acceptedFixes);

    // A second fix with the same timestamp (another position)
    const log = createRunLog();
    log.event("start", T0);
    let duplicateSeq = -1;
    fixes.forEach((fix, index) => {
      log.fix(fix);
      if (index === 50) duplicateSeq = log.fix({ ...fix, lat: fix.lat + 0.0001 }).seq;
    });
    log.event("finish", fixes[fixes.length - 1].timestamp);
    const withDuplicate = replay(log.records, testRunConfig());
    expect(withDuplicate.statuses.get(duplicateSeq)).toBe("duplicate");
    expect(withDuplicate.summary.distanceM).toBe(baseline.distanceM);
  });

  it("rejects out of order, stale and invalid fixes, accepts a null accuracy and keeps a speed of 0", () => {
    const log = createRunLog();
    log.event("start", T0);
    const at = (second: number, patch: Partial<RawFix> = {}): RawFix => ({
      timestamp: T0 + second * 1000,
      receivedAt: T0 + second * 1000 + 100,
      lat: 48.85 + second * 0.00002,
      lon: 2.3,
      accuracy: 5,
      altitude: null,
      altitudeAccuracy: null,
      speed: 2.5,
      heading: null,
      ...patch,
    });
    const accepted = log.fix(at(1));
    const nullAccuracy = log.fix(at(2, { accuracy: null }));
    const outOfOrder = log.fix(at(1.5));
    const stale = log.fix(at(3, { receivedAt: T0 + 3000 + 60_000 }));
    const nanLat = log.fix(at(4, { lat: Number.NaN }));
    const zero = log.fix(at(5, { lat: 0, lon: 0 }));
    const lat95 = log.fix(at(6, { lat: 95 }));
    const negativeAccuracy = log.fix(at(7, { accuracy: -1 }));
    const inaccurate = log.fix(at(8, { accuracy: 200 }));
    const still = log.fix(at(9, { speed: 0 }));
    const engine = createRunEngine(testRunConfig());
    const results = log.records.map((record) => engine.apply(record));
    const statuses = engine.fixStatuses();
    expect(statuses.get(accepted.seq)).toBe("accepted");
    expect(statuses.get(nullAccuracy.seq)).toBe("accepted");
    expect(statuses.get(outOfOrder.seq)).toBe("out_of_order");
    expect(statuses.get(stale.seq)).toBe("stale");
    expect(statuses.get(nanLat.seq)).toBe("invalid");
    expect(statuses.get(zero.seq)).toBe("invalid");
    expect(statuses.get(lat95.seq)).toBe("invalid");
    expect(statuses.get(negativeAccuracy.seq)).toBe("invalid");
    expect(statuses.get(inaccurate.seq)).toBe("inaccurate");
    expect(statuses.get(still.seq)).toBe("accepted");
    expect(results[0]).toBeNull(); // events return null
    expect(results[1]).toBe("accepted");
    expect(engine.lastFix()?.speed).toBe(0);
    expect(engine.summary(T0 + 10_000).quality.rejected).toEqual({
      out_of_order: 1,
      stale: 1,
      invalid: 4,
      inaccurate: 1,
    });
  });

  it("replaces a timestamp far in the future by the reception time", () => {
    const log = createRunLog();
    log.event("start", T0);
    const future = log.fix({
      timestamp: T0 + 3_600_000,
      receivedAt: T0 + 1000,
      lat: 48.85,
      lon: 2.3,
      accuracy: 5,
      altitude: null,
      altitudeAccuracy: null,
      speed: null,
      heading: null,
    });
    const { track } = replay(log.records, testRunConfig());
    expect(track[0].seq).toBe(future.seq);
    expect(track[0].t).toBe(T0 + 1000);
  });

  it("corrects a device clock that is constantly behind or ahead instead of rejecting every fix", () => {
    for (const offsetMs of [-45_000, 120_000]) {
      // timestamp = system time + offset: the positions are fresh, only the device clock is wrong
      const fixes = cleanFixes([line(1000, 1000 / 300)]).map((fix) => ({ ...fix, timestamp: fix.timestamp + offsetMs }));
      const log = createRunLog();
      log.event("start", T0);
      for (const fix of fixes) log.fix(fix);
      log.event("finish", T0 + 300_000);
      const { summary } = replay(log.records, testRunConfig());
      expect(summary.quality.rejected.stale ?? 0).toBe(0);
      expect(summary.distanceM).toBeGreaterThan(990);
      expect(summary.distanceM).toBeLessThan(1010);
      expect(summary.avgPaceSecPerKm).toBeCloseTo(300, -1);
    }
  });

  it("still rejects a cached position on a device whose clock is behind", () => {
    const behind = -45_000;
    const fixes = cleanFixes([line(300, 3)]).map((fix) => ({ ...fix, timestamp: fix.timestamp + behind }));
    const log = createRunLog();
    log.event("start", T0);
    for (const fix of fixes.slice(0, 20)) log.fix(fix);
    // Delivered now, but dated 60 s before the other positions of this device
    const cached = log.fix({ ...fixes[20], timestamp: fixes[20].timestamp - 60_000 });
    for (const fix of fixes.slice(21)) log.fix(fix);
    const { statuses } = replay(log.records, testRunConfig());
    expect(statuses.get(cached.seq)).toBe("stale");
  });

  it("marks fixes before the start and while preparing without counting them", () => {
    const fixes = cleanFixes([line(300, 3)]);
    const log = createRunLog();
    const early = log.fix(fixes[0]);
    log.event("start", fixes[5].timestamp);
    // Timed before the start, delivered after it (the records are stamped in the order they are written)
    const late = log.fix({ ...fixes[1], receivedAt: fixes[5].timestamp + 200 });
    for (const fix of fixes.slice(6)) log.fix(fix);
    const { statuses, summary } = replay(log.records, testRunConfig());
    expect(statuses.get(early.seq)).toBe("paused");
    expect(statuses.get(late.seq)).toBe("stale");
    expect(summary.status).toBe("recording");
  });
});

describe("segments, gaps and relocation", () => {
  it("a silence longer than gapMs opens a new segment, counts nothing across it and makes its lap incomplete", () => {
    const fixes = cleanFixes([line(2500, 3)]).filter((fix) => fix.timestamp <= T0 + 400_000 || fix.timestamp >= T0 + 431_000);
    const { summary } = replay(simpleRun(fixes), testRunConfig());
    expect(summary.segments).toHaveLength(2);
    expect(summary.segments[0].endReason).toBe("gap");
    expect(summary.gaps).toHaveLength(1);
    expect(summary.gaps[0]).toMatchObject({ from: T0 + 400_000, to: T0 + 431_000, reason: "signal_lost" });
    expect(summary.gaps[0].straightLineM).toBeCloseTo(93, 0);
    // 93 m are not observed: they are not counted
    expect(Math.abs(summary.distanceM - (2500 - 93))).toBeLessThan(2);
    expect(summary.unobservedMs).toBe(31_000);
    expect(summary.quality.flags).toContain("partial");
    expect(summary.laps.map((lap) => [lap.kind, lap.complete])).toEqual([
      ["auto", true],
      ["auto", false],
      ["final", false],
    ]);
    expect(summary.calories.status).toBe("unavailable");
  });

  it("relocation: 3 consistent fixes 400 m further after 5 s open a new segment and tracking continues", () => {
    // 900 m in 300 s, then the GPS comes back 5 s later 400 m further (1 300 m) and the run goes on for 600 m
    const before = cleanFixes([line(900, 3)]);
    const after = cleanFixes([line(600, 3)], T0 + 305_000).map((fix) => shiftEast(fix, 1300));
    const records = simpleRun([...before, ...after]);
    const { summary, statuses, track } = replay(records, testRunConfig());
    const afterSeqs = fixRecords(records).slice(before.length).map((fix) => fix.seq);
    expect(afterSeqs.slice(0, 5).map((seq) => statuses.get(seq))).toEqual(["accepted", "accepted", "accepted", "accepted", "accepted"]);
    expect(summary.segments).toHaveLength(2);
    expect(summary.segments[0].endReason).toBe("relocation");
    expect(summary.gaps).toHaveLength(1);
    expect(summary.gaps[0].reason).toBe("relocation");
    expect(summary.gaps[0].straightLineM).toBeCloseTo(400, -1);
    expect(Math.abs(summary.distanceM - 1500)).toBeLessThan(3);
    expect(track[track.length - 1].seq).toBe(afterSeqs[afterSeqs.length - 1]);
  });

  it("a coarse first fix contradicted by accurate fixes is corrected without a gap: the run is not partial", () => {
    // Cold start: the first fix is 100 m off with a reported accuracy of 50 m, the next ones are accurate (5 m)
    const fixes = cleanFixes([line(1000, 3)]).map((fix, index) => (index === 0 ? { ...shiftNorth(fix, 100), accuracy: 50 } : fix));
    const { summary } = replay(simpleRun(fixes), testRunConfig({ weightKg: 70 }));
    expect(summary.gaps).toEqual([]);
    expect(summary.quality.flags).not.toContain("partial");
    expect(summary.unobservedMs).toBe(0);
    expect(summary.calories.status).toBe("estimated");
    // Counted from the first accurate fix (3 m after the start); the 100 m error is never counted
    expect(Math.abs(summary.distanceM - 997)).toBeLessThan(2);
    // Control: the same jump between accurate fixes is a real relocation (unobserved displacement)
    const accurate = cleanFixes([line(1000, 3)]).map((fix, index) => (index === 0 ? shiftNorth(fix, 100) : fix));
    expect(replay(simpleRun(accurate), testRunConfig()).summary.gaps.map((gap) => gap.reason)).toEqual(["relocation"]);
  });

  it("isolated inconsistent candidates never block the filter", () => {
    const fixes = cleanFixes([line(900, 3)]);
    const prng = createPrng(7);
    // Every 10th fix is a wild jump in a random direction
    const wild = (fix: RawFix) => shiftEast(shiftNorth(fix, (prng() - 0.5) * 2000), (prng() - 0.5) * 2000);
    const noisy = fixes.map((fix, index) => (index % 10 === 5 ? wild(fix) : fix));
    const { summary } = replay(simpleRun(noisy), testRunConfig());
    expect(summary.segments).toHaveLength(1);
    expect(Math.abs(summary.distanceM - 900)).toBeLessThan(3);
    expect(summary.quality.rejected.jump).toBe(30);
  });

  it("restore records an app_interrupted gap, breaks the segment and flags the run", () => {
    const fixes = cleanFixes([line(900, 3)]).filter((fix) => fix.timestamp <= T0 + 100_000 || fix.timestamp >= T0 + 160_000);
    const records = mergeRecords(fixes, [
      { type: "start", at: T0 },
      { type: "restore", at: T0 + 159_500, data: { lastSeenAt: T0 + 100_300 } },
      { type: "finish", at: T0 + 300_000 },
    ]);
    const { summary } = replay(records, testRunConfig());
    expect(summary.gaps).toEqual([{ from: T0 + 100_300, to: T0 + 159_500, reason: "app_interrupted", straightLineM: null }]);
    expect(summary.segments.map((segment) => segment.endReason)).toEqual(["restore", "finish"]);
    expect(summary.quality.flags).toEqual(expect.arrayContaining(["partial", "recovered"]));
    expect(summary.unobservedMs).toBe(59_200);
  });
});

describe("unobserved time", () => {
  it("records a gap when the first fix comes more than gapMs after the start, and before a pause", () => {
    const fixes = cleanFixes([line(900, 3)]).filter((fix) => fix.timestamp >= T0 + 20_000 && fix.timestamp <= T0 + 250_000);
    const records = mergeRecords(fixes, [
      { type: "start", at: T0 },
      { type: "pause", at: T0 + 280_000 },
      { type: "finish", at: T0 + 300_000 },
    ]);
    const { summary } = replay(records, testRunConfig({ weightKg: 70 }));
    expect(summary.gaps).toEqual([
      { from: T0, to: T0 + 20_000, reason: "signal_lost", straightLineM: null },
      { from: T0 + 250_000, to: T0 + 280_000, reason: "signal_lost", straightLineM: null },
    ]);
    expect(summary.activeMs).toBe(280_000);
    expect(summary.observedMs).toBe(230_000);
    expect(summary.unobservedMs).toBe(50_000);
    expect(summary.laps[0].complete).toBe(false);
    expect(summary.calories.status).toBe("partial");
  });

  it("a run without any usable fix has no distance, a no_gps flag and one gap", () => {
    const log = createRunLog().event("start", T0).event("finish", T0 + 600_000);
    const { summary } = replay(log.records, testRunConfig({ weightKg: 70 }));
    expect(summary.distanceM).toBe(0);
    expect(summary.distanceSource).toBe("none");
    expect(summary.avgPaceSecPerKm).toBeNull();
    expect(summary.quality.coverage).toBe(0);
    expect(summary.quality.flags).toEqual(expect.arrayContaining(["no_gps", "partial"]));
    expect(summary.gaps).toEqual([{ from: T0, to: T0 + 600_000, reason: "signal_lost", straightLineM: null }]);
    expect(summary.calories).toMatchObject({ status: "unavailable", reason: "no_speed_data" });
    expect(summary.laps).toEqual([
      { index: 0, kind: "final", startActiveMs: 0, endActiveMs: 600_000, durationMs: 600_000, distanceM: 0, paceSecPerKm: null, complete: false },
    ]);
  });

  it("ignores every record after the finish", () => {
    const fixes = cleanFixes([line(600, 3)]);
    const records = simpleRun(fixes.slice(0, 100));
    const finished = replay(records, testRunConfig()).summary;
    const log = createRunLog(records.length + 1);
    log.fixes(fixes.slice(100));
    log.event("resume", fixes[150].timestamp).event("pause", fixes[160].timestamp).event("lap", fixes[170].timestamp);
    log.steps(fixes[180].timestamp, 100);
    const after = replay([...records, ...log.records], testRunConfig());
    expect(after.summary).toEqual(finished);
    expect(after.statuses.get(records.length + 1)).toBe("paused");
  });

  it("keeps the moving time close to zero while standing in noise", () => {
    // AR(1) noise σ 5 m on a still phone for 10 minutes
    const still = toFixes(addNoise(samplePath([{ kind: "stand", durationMs: 10 * MIN }]), { sigmaM: 5, rho: 0.9, seed: 1000 }), { accuracy: 8 });
    const standing = replay(simpleRun(still), testRunConfig()).summary;
    expect(standing.movingMs).toBeLessThan(60_000);
    const walk = toFixes(addNoise(samplePath([line(240, 0.8)]), { sigmaM: 3, seed: 1000 }), { accuracy: 5 });
    const walking = replay(simpleRun(walk), testRunConfig()).summary;
    expect(walking.movingMs).toBeGreaterThan(0.8 * walking.observedMs);
  });
});

describe("pauses", () => {
  it("fixes during a pause add nothing and the resume opens a new segment", () => {
    // Walks 200 m while paused
    const fixes = cleanFixes([line(600, 3), line(200, 1.5), line(600, 3)]);
    const pauseAt = T0 + 200_000;
    const resumeAt = pauseAt + (200 / 1.5) * 1000;
    const records = mergeRecords(fixes, [
      { type: "start", at: T0 },
      { type: "pause", at: pauseAt },
      { type: "resume", at: resumeAt },
      { type: "finish", at: fixes[fixes.length - 1].timestamp },
    ]);
    const { summary } = replay(records, testRunConfig());
    expect(Math.abs(summary.distanceM - 1200)).toBeLessThan(3);
    expect(summary.segments).toHaveLength(2);
    expect(summary.quality.rejected.paused).toBeGreaterThan(120);
  });

  it("a manual pause is never ended by auto_resume, auto events apply data.since", () => {
    const engine = createRunEngine(testRunConfig());
    const log = createRunLog();
    log.event("start", T0);
    log.event("pause", T0 + 100_000);
    log.event("auto_resume", T0 + 150_000, { since: T0 + 140_000 });
    log.records.forEach((record) => engine.apply(record));
    expect(engine.status()).toBe("paused");
    expect(engine.pauseKind()).toBe("manual");
    engine.apply({ kind: "event", seq: 10, type: "resume", at: T0 + 200_000 });
    expect(engine.status()).toBe("recording");
    expect(engine.summary(T0 + 300_000).activeMs).toBe(200_000);

    const auto = createRunEngine(testRunConfig());
    const events = createRunLog()
      .event("start", T0)
      .event("auto_pause", T0 + 130_000, { since: T0 + 120_000 })
      .event("auto_resume", T0 + 190_000, { since: T0 + 185_000 })
      .event("finish", T0 + 300_000).records;
    events.forEach((record) => auto.apply(record));
    const summary = auto.summary(T0 + 999_999);
    expect(summary.pausedMs).toBe(65_000);
    expect(summary.activeMs).toBe(235_000);
    expect(summary.elapsedMs).toBe(300_000);
  });

  it("clamps data.since between the previous event and the event", () => {
    const engine = createRunEngine(testRunConfig());
    createRunLog()
      .event("start", T0)
      .event("hidden", T0 + 50_000)
      .event("auto_pause", T0 + 60_000, { since: T0 + 10_000 })
      .event("auto_resume", T0 + 90_000, { since: T0 + 95_000 })
      .event("finish", T0 + 100_000)
      .records.forEach((record) => engine.apply(record));
    // Pause from 50 s (previous event) to 90 s (the event itself)
    expect(engine.summary(0).pausedMs).toBe(40_000);
  });

  it("a pause during an automatic pause makes it manual", () => {
    const engine = createRunEngine(testRunConfig());
    createRunLog()
      .event("start", T0)
      .event("auto_pause", T0 + 10_000)
      .event("pause", T0 + 12_000)
      .event("auto_resume", T0 + 20_000)
      .records.forEach((record) => engine.apply(record));
    expect(engine.status()).toBe("paused");
    expect(engine.pauseKind()).toBe("manual");
  });

  it("an automatic pause that began in the past does not count the stop, and the departure after auto_resume is kept", () => {
    // Runs 600 m, stops 60 s, runs 600 m. The detector confirms the stop 6 s late and the restart 3 s late.
    const fixes = cleanFixes([line(600, 3), { kind: "stand", durationMs: 60_000 }, line(600, 3)]);
    const stopAt = T0 + 200_000;
    const goAt = stopAt + 60_000;
    const records = mergeRecords(fixes, [
      { type: "start", at: T0 },
      { type: "auto_pause", at: stopAt + 6_000, data: { since: stopAt } },
      { type: "auto_resume", at: goAt + 3_000, data: { since: goAt } },
      { type: "finish", at: fixes[fixes.length - 1].timestamp },
    ]);
    const { summary, track } = replay(records, testRunConfig());
    expect(summary.pausedMs).toBe(60_000);
    expect(summary.activeMs).toBe(400_000);
    expect(Math.abs(summary.distanceM - 1200)).toBeLessThan(3);
    expect(summary.observedMs).toBe(400_000);
    expect(Math.abs((summary.avgPaceSecPerKm ?? 0) - 1000 / 3)).toBeLessThan(2);
    // Active time never goes backwards along the trace
    for (let i = 1; i < track.length; i++) expect(track[i].activeMs).toBeGreaterThanOrEqual(track[i - 1].activeMs);
    // The fixes of the first 3 s after the restart were processed again and accepted
    expect(track.some((point) => point.t === goAt + 1000)).toBe(true);
  });
});

describe("laps", () => {
  it("auto laps at 1 km on a 3.5 km run at 12 km/h: three complete 300 s laps and a final lap", () => {
    const { summary } = replay(simpleRun(cleanFixes([line(3500, kmh(12))])), testRunConfig());
    expect(summary.laps).toHaveLength(4);
    summary.laps.slice(0, 3).forEach((lap, index) => {
      expect(lap.kind).toBe("auto");
      expect(lap.complete).toBe(true);
      expect(lap.distanceM).toBe(1000);
      expect(Math.abs(lap.durationMs - 300_000)).toBeLessThan(1000);
      expect(Math.abs(lap.startActiveMs - index * 300_000)).toBeLessThan(1000);
      expect(Math.abs((lap.paceSecPerKm ?? 0) - 300)).toBeLessThan(1);
    });
    const final = summary.laps[3];
    expect(final.kind).toBe("final");
    expect(final.complete).toBe(false);
    expect(Math.abs(final.distanceM - 500)).toBeLessThan(1);
    expect(Math.abs(final.durationMs - 150_000)).toBeLessThan(1000);
    expect(summary.laps.reduce((sum, lap) => sum + lap.durationMs, 0)).toBe(summary.activeMs);
  });

  it("manual laps split at the event time with the distance counted at that moment", () => {
    const fixes = cleanFixes([line(900, 3)]);
    const records = mergeRecords(fixes, [
      { type: "start", at: T0 },
      { type: "lap", at: T0 + 100_000 },
      { type: "finish", at: T0 + 300_000 },
    ]);
    const { summary } = replay(records, testRunConfig({ settings: { ...testRunConfig().settings, autoLapMeters: null } }));
    expect(summary.laps.map((lap) => lap.kind)).toEqual(["manual", "final"]);
    expect(summary.laps[0].durationMs).toBe(100_000);
    expect(Math.abs(summary.laps[0].distanceM - 300)).toBeLessThan(2);
    expect(summary.laps[1].durationMs).toBe(200_000);
    expect(Math.abs(summary.laps[0].distanceM + summary.laps[1].distanceM - summary.distanceM)).toBeLessThan(1e-9);
  });
});

describe("clock", () => {
  it("clamps event times that go backwards and flags the run", () => {
    const engine = createRunEngine(testRunConfig());
    createRunLog()
      .event("start", T0)
      .event("pause", T0 + 60_000)
      .event("resume", T0 + 50_000)
      .event("finish", T0 + 110_000)
      .records.forEach((record) => engine.apply(record));
    const summary = engine.summary(0);
    expect(summary.quality.clockAdjustments).toBe(1);
    expect(summary.quality.flags).toContain("clock_adjusted");
    // The resume is clamped to the pause: no negative pause, and the next event keeps its spacing
    expect(summary.pausedMs).toBe(0);
    expect(summary.elapsedMs).toBe(120_000);
    expect(summary.activeMs).toBe(120_000);
  });

  it("keeps one time base when the device clock is set back during the run (fixes, events and now)", () => {
    const fixes = cleanFixes([line(1200, 3)]);
    // From 200 s on, the system clock is 1 hour late: fix timestamps, reception times and the finish event alike
    const HOUR = 3_600_000;
    const late = (fix: RawFix) => ({ ...fix, timestamp: fix.timestamp - HOUR, receivedAt: fix.receivedAt - HOUR });
    const moved = fixes.map((fix) => (fix.timestamp >= T0 + 200_000 ? late(fix) : fix));
    const records = simpleRun(moved, { finishAt: T0 + 400_000 - HOUR });
    const { summary, statuses, track } = replay(records, testRunConfig());
    expect(summary.quality.clockAdjustments).toBe(1);
    expect(summary.quality.flags).toContain("clock_adjusted");
    expect(summary.segments).toHaveLength(1);
    expect([...statuses.values()].every((status) => status === "accepted")).toBe(true);
    expect(Math.abs(summary.distanceM - 1200)).toBeLessThan(2);
    expect(summary.elapsedMs).toBe(400_000);
    expect(summary.activeMs).toBe(400_000);
    expect(Math.abs((summary.avgPaceSecPerKm ?? 0) - 1000 / 3)).toBeLessThan(2);
    for (let i = 1; i < track.length; i++) expect(track[i].t).toBeGreaterThan(track[i - 1].t);
    for (const lap of summary.laps) expect(lap.endActiveMs).toBeLessThanOrEqual(summary.activeMs);
  });
});

describe("replay", () => {
  it("equals the live engine fed record by record", () => {
    const fixes = cleanFixes([line(800, 3), { kind: "stand", durationMs: 40_000 }, line(700, 3.2)]);
    const records = mergeRecords(fixes, [
      { type: "start", at: T0 },
      { type: "lap", at: T0 + 120_000 },
      { type: "auto_pause", at: T0 + 275_000, data: { since: T0 + 268_000 } },
      { type: "auto_resume", at: T0 + 310_000, data: { since: T0 + 307_000 } },
      { type: "hidden", at: T0 + 320_000 },
      { type: "finish", at: fixes[fixes.length - 1].timestamp },
    ]);
    const config = testRunConfig({ weightKg: 70, stepLengthM: 0.8 });
    const live = createRunEngine(config);
    const snapshots: RunSummary[] = [];
    records.forEach((record, index) => {
      live.apply(record);
      if (index % 50 === 0) snapshots.push(live.summary(T0 + index * 1000));
    });
    const replayed = replay(records, config);
    expect(live.summary(0)).toEqual(replayed.summary);
    expect([...live.track()]).toEqual(replayed.track);
    expect(new Map(live.fixStatuses())).toEqual(replayed.statuses);
    // Order of the input does not matter for replay
    const shuffled = [...records].reverse();
    expect(replay(shuffled, config).summary).toEqual(replayed.summary);
    expect(snapshots.length).toBeGreaterThan(5);
  });
});

describe("treadmill", () => {
  const treadmillRun = (options: { manual?: number | null; steps?: boolean; weightKg?: number | null; stepLengthM?: number | null }) => {
    const log = createRunLog();
    log.event("start", T0);
    if (options.steps) log.steps(T0 + 1000, 0, "native", true);
    for (let second = 5; second <= 1800; second += 5) {
      if (options.steps) log.steps(T0 + second * 1000, Math.round(second * 2.8));
      if (second % 60 === 0) {
        log.fix(stillFix(second));
      }
    }
    log.event("finish", T0 + 1_800_000);
    return replay(log.records, testRunConfig({ mode: "treadmill", weightKg: options.weightKg ?? null, stepLengthM: options.stepLengthM ?? null }), {
      manualDistanceM: options.manual ?? null,
    });
  };

  it("uses the manual distance over the active time", () => {
    const { summary, statuses } = treadmillRun({ manual: 5000, weightKg: 70 });
    expect(summary.distanceM).toBe(5000);
    expect(summary.distanceSource).toBe("manual");
    expect(summary.avgPaceSecPerKm).toBe(360);
    expect(summary.movingMs).toBeNull();
    expect(summary.quality.flags).toEqual(expect.arrayContaining(["no_gps", "manual_distance"]));
    expect([...statuses.values()].every((status) => status === "paused")).toBe(true);
    expect(summary.calories.status).toBe("estimated");
    expect(summary.calories.activeKcal).toBeCloseTo(activeKcal(metForSpeed(5000 / 1800), 70, 1_800_000), 6);
    expect(summary.laps).toHaveLength(1);
    expect(summary.laps[0].distanceM).toBe(5000);
  });

  it("without a weight, calories are unavailable", () => {
    const { summary } = treadmillRun({ manual: 5000 });
    expect(summary.calories).toMatchObject({ status: "unavailable", activeKcal: null, reason: "no_weight" });
  });

  it("estimates the distance from steps and a calibrated step length", () => {
    const { summary } = treadmillRun({ steps: true, stepLengthM: 0.9 });
    expect(summary.steps.source).toBe("native");
    expect(summary.steps.count).toBe(5040);
    expect(summary.distanceSource).toBe("steps_estimate");
    expect(summary.distanceM).toBeCloseTo(5040 * 0.9, 9);
  });

  it("has no distance at all without manual distance, steps or step length", () => {
    const { summary } = treadmillRun({ weightKg: 70 });
    expect(summary.distanceSource).toBe("none");
    expect(summary.distanceM).toBe(0);
    expect(summary.avgPaceSecPerKm).toBeNull();
    expect(summary.calories).toMatchObject({ status: "unavailable", reason: "no_speed_data" });
  });
});

describe("calories", () => {
  it("70 kg at a constant 12 km/h for 30 min matches activeKcal(metForSpeed(12 km/h)) within 2 %", () => {
    const { summary } = replay(simpleRun(cleanFixes([line(6000, kmh(12))])), testRunConfig({ weightKg: 70 }));
    const expected = activeKcal(metForSpeed(kmh(12)), 70, 30 * MIN);
    expect(summary.calories.status).toBe("estimated");
    expect(summary.calories.weightKg).toBe(70);
    expect(Math.abs((summary.calories.activeKcal ?? 0) - expected) / expected).toBeLessThan(0.02);
  });

  it("gives slow phases their own MET and flags unobserved time as partial", () => {
    const fixes = cleanFixes([line(1500, kmh(12)), line(500, kmh(4))]);
    const { summary } = replay(simpleRun(fixes), testRunConfig({ weightKg: 70 }));
    const expected = activeKcal(metForSpeed(kmh(12)), 70, 7.5 * MIN) + activeKcal(metForSpeed(kmh(4)), 70, 7.5 * MIN);
    expect(Math.abs((summary.calories.activeKcal ?? 0) - expected) / expected).toBeLessThan(0.03);

    const withGap = fixes.filter((fix) => fix.timestamp < T0 + 100_000 || fix.timestamp > T0 + 130_000);
    expect(replay(simpleRun(withGap), testRunConfig({ weightKg: 70 })).summary.calories.status).toBe("partial");
  });
});

describe("steps", () => {
  const baselineRun = (source: "native" | "motion") => {
    const other = source === "native" ? "motion" : "native";
    const log = createRunLog();
    log.event("start", T0);
    log.steps(T0 + 1000, 500, source, true); // provider started with an old total
    log.steps(T0 + 6000, 515, source);
    log.steps(T0 + 11_000, 530, source);
    log.event("pause", T0 + 12_000);
    log.steps(T0 + 20_000, 600, source); // while paused: not counted
    log.event("resume", T0 + 30_000);
    log.steps(T0 + 31_000, 610, source); // new reference after the resume
    log.steps(T0 + 36_000, 625, source);
    log.steps(T0 + 41_000, 10, source, true); // provider restarted
    log.steps(T0 + 46_000, 25, source);
    log.steps(T0 + 100_000, 125, source); // 54 s without sample: counted
    log.steps(T0 + 105_000, 140, other); // another source: ignored
    log.event("finish", T0 + 110_000);
    return replay(log.records, testRunConfig()).summary;
  };

  it("handles baselines, ignores samples while paused and measures the coverage of a motion estimate", () => {
    const summary = baselineRun("motion");
    expect(summary.steps.source).toBe("motion");
    expect(summary.steps.status).toBe("estimated");
    expect(summary.steps.count).toBe(15 + 15 + 15 + 15 + 100);
    // Covered: 5 + 5 + 5 + 5 s over 92 s of active time (110 s minus the 18 s pause); the 54 s silence is not
    expect(summary.activeMs).toBe(92_000);
    expect(summary.steps.coverage).toBeCloseTo(20_000 / 92_000, 12);
    expect(summary.steps.cadenceSpm).toBeNull();
  });

  it("covers the whole interval between two samples of the phone's pedometer, however long, but never a pause", () => {
    const summary = baselineRun("native");
    expect(summary.steps.source).toBe("native");
    expect(summary.steps.status).toBe("measured");
    expect(summary.steps.count).toBe(15 + 15 + 15 + 15 + 100);
    // The pedometer counted during the 54 s without sample (screen locked): covered. The pause and the restart of the
    // provider are not (no reference across them)
    expect(summary.steps.coverage).toBeCloseTo(74_000 / 92_000, 12);
    expect(summary.steps.cadenceSpm).toBeCloseTo(160 / (74_000 / MIN), 9);
  });

  /**
   * A run of the app before the pedometer: motion samples every 5 s, nothing for 6 min with the screen locked (the
   * motion events stop), then a new baseline at the return. Its numbers must stay those computed by run-engine-3.
   */
  const lockedMotionRun = () => {
    const log = createRunLog();
    log.event("start", T0);
    log.steps(T0, 0, "motion", true);
    for (let second = 5; second <= 120; second += 5) log.steps(T0 + second * 1000, (second / 5) * 14, "motion");
    log.steps(T0 + 480_000, 336, "motion", true);
    for (let second = 485; second <= 600; second += 5) log.steps(T0 + second * 1000, 336 + ((second - 480) / 5) * 14, "motion");
    log.event("finish", T0 + 600_000);
    return log.records;
  };

  it("replays an old motion run with the screen locked exactly as before: the silence is neither counted nor covered", () => {
    const { summary } = replay(lockedMotionRun(), testRunConfig());
    expect(summary.steps).toEqual({ source: "motion", status: "estimated", count: 672, cadenceSpm: 168, coverage: 0.4 });
    expect(summary.activeMs).toBe(600_000);
    expect(summary.algorithmVersion).toBe(RUN_ALGORITHM_VERSION);
  });

  it("counts and covers a locked stretch of the pedometer: one jump at the return, dated at the return", () => {
    const log = createRunLog();
    log.event("start", T0);
    log.steps(T0, 0, "native", true);
    for (let second = 5; second <= 120; second += 5) log.steps(T0 + second * 1000, (second / 5) * 14, "native");
    // Screen locked for 6 min: no sample at all (the page was suspended), then everything counted meanwhile
    log.steps(T0 + 485_000, 336 + 1008 + 14, "native");
    for (let second = 490; second <= 600; second += 5) log.steps(T0 + second * 1000, 1358 + ((second - 485) / 5) * 14, "native");
    log.event("finish", T0 + 600_000);
    const { summary } = replay(log.records, testRunConfig());
    expect(summary.steps).toEqual({ source: "native", status: "measured", count: 1680, cadenceSpm: 168, coverage: 1 });
  });

  /**
   * The walk that motivated run-engine-5 (Android app 1.2.0, the phone's pedometer, screen locked from the start,
   * automatic pause on). Android delivered the pedometer's events in batches minutes apart (gaps of 227 s, 277 s and
   * 135 s) while the GPS service kept running, and the GPS shows a walk all along but about 30 s at 549-580 s. The
   * batch of 416 steps delivered at 584 s closed a stretch begun at 306 s, across the automatic pause: run-engine-4
   * dropped the reference at the pause and kept 697 of the 1113 steps (coverage 0.648). Its events and step samples,
   * with their seqs, times in ms from the start.
   */
  const lockedWalk = (): RunRecord[] => {
    const event = (seq: number, type: "start" | "auto_pause" | "auto_resume" | "finish", at: number, since?: number): RunRecord =>
      since === undefined
        ? { kind: "event", seq, type, at: T0 + at }
        : { kind: "event", seq, type, at: T0 + at, data: { since: T0 + since } };
    const sample = (seq: number, at: number, total: number, baseline = false): RunRecord =>
      baseline
        ? { kind: "steps", seq, at: T0 + at, total, source: "native", baseline: true }
        : { kind: "steps", seq, at: T0 + at, total, source: "native" };
    return [
      event(0, "start", 0),
      sample(6, 55, 0, true),
      sample(7, 5003, 0),
      sample(10, 6661, 0),
      event(11, "auto_pause", 6661, 1161),
      event(18, "auto_resume", 12659, 8161),
      sample(19, 8161, 0, true),
      sample(20, 12659, 0),
      sample(21, 13537, 0),
      sample(24, 14545, 0),
      sample(31, 21019, 2),
      sample(38, 27010, 31),
      sample(45, 28010, 36),
      sample(64, 49505, 64),
      sample(70, 56027, 77),
      sample(77, 62014, 88),
      sample(83, 63013, 90),
      sample(308, 290223, 506),
      sample(314, 296092, 515),
      sample(320, 301096, 524),
      sample(326, 306096, 533),
      sample(327, 306364, 534),
      sample(333, 306696, 535),
      event(578, "auto_pause", 554667, 549161),
      event(609, "auto_resume", 584680, 580161),
      sample(610, 584391, 951),
      sample(746, 719749, 1109),
      sample(747, 720355, 1110),
      sample(751, 723287, 1113),
      event(752, "finish", 723287),
    ];
  };

  it("counts every step of a locked walk whose batch of the pedometer spans an automatic pause (run-engine-5)", () => {
    const { summary } = replay(lockedWalk(), testRunConfig());
    expect(summary.pausedMs).toBe(7_000 + 31_000);
    expect(summary.steps).toMatchObject({ source: "native", status: "measured", count: 1113 });
    expect(summary.steps.coverage).toBeGreaterThanOrEqual(0.98);
    // A walking cadence over the covered time, the 31 s of the pause excluded from it: 1113 steps over 690 732 ms
    // (92.5 steps/min if the pause were covered)
    expect(summary.steps.cadenceSpm).toBeCloseTo((1113 * 60_000) / 690_732, 6);
  });

  /** Origin, 100 steps by 60 s, then a stretch the tracker could not close before an automatic pause at 120 s. */
  const carriedPause = () => {
    const log = createRunLog();
    log.event("start", T0);
    log.steps(T0, 0, "native", true);
    log.steps(T0 + 60_000, 100, "native");
    log.event("auto_pause", T0 + 125_000, { since: T0 + 120_000 });
    return log;
  };

  it("closes the carried stretch at a finish during the automatic pause, with the sample written while paused", () => {
    const log = carriedPause();
    log.steps(T0 + 180_000, 220, "native");
    log.event("finish", T0 + 180_000);
    const { summary } = replay(log.records, testRunConfig());
    expect(summary.activeMs).toBe(120_000);
    expect(summary.steps).toEqual({ source: "native", status: "measured", count: 220, cadenceSpm: 110, coverage: 1 });
  });

  it("drops the carried reference when the automatic pause is made manual, or ended by a resume touched", () => {
    const manual = carriedPause();
    manual.event("pause", T0 + 130_000);
    manual.steps(T0 + 180_000, 220, "native");
    manual.event("finish", T0 + 180_000);
    expect(replay(manual.records, testRunConfig()).summary.steps).toMatchObject({ count: 100, coverage: 0.5 });

    const resumed = carriedPause();
    resumed.event("resume", T0 + 150_000);
    resumed.steps(T0 + 150_000, 160, "native");
    resumed.steps(T0 + 180_000, 220, "native");
    resumed.event("finish", T0 + 180_000);
    // 100 steps by 60 s, then 60 from the reference of the resume: the 60 of the carried stretch are not counted
    expect(replay(resumed.records, testRunConfig()).summary.steps).toMatchObject({ count: 160, coverage: 90_000 / 150_000 });
  });

  it("estimates steps from the GPS distance and the step length when nothing is measured", () => {
    const { summary } = replay(simpleRun(cleanFixes([line(1200, 3)])), testRunConfig({ stepLengthM: 1.2 }));
    expect(summary.steps.source).toBe("distance_estimate");
    expect(summary.steps.status).toBe("estimated");
    expect(summary.steps.count).toBeCloseTo(summary.distanceM / 1.2, 9);
    expect(summary.steps.cadenceSpm).toBeCloseTo(summary.distanceM / 1.2 / (summary.observedMs / MIN), 9);
  });

  it("is unavailable without samples nor step length", () => {
    const { summary } = replay(simpleRun(cleanFixes([line(300, 3)])), testRunConfig());
    expect(summary.steps).toEqual({ source: "none", status: "unavailable", count: null, cadenceSpm: null, coverage: 0 });
  });
});

describe("live values", () => {
  it("shows the current pace of the current segment only while recording", () => {
    const fixes = cleanFixes([line(600, 3)]);
    const engine = createRunEngine(testRunConfig());
    engine.apply({ kind: "event", seq: 1, type: "start", at: T0 });
    fixes.slice(0, 5).forEach((fix, index) => engine.apply({ kind: "fix", seq: 2 + index, ...fix }));
    expect(engine.summary(fixes[4].receivedAt).currentPaceSecPerKm).toBeNull(); // not enough distance yet
    fixes.slice(5, 120).forEach((fix, index) => engine.apply({ kind: "fix", seq: 7 + index, ...fix }));
    const now = fixes[119].receivedAt;
    expect(Math.abs((engine.summary(now).currentPaceSecPerKm ?? 0) - 1000 / 3)).toBeLessThan(15);
    // The last fix is older than gapMs: no current pace
    expect(engine.summary(now + 20_000).currentPaceSecPerKm).toBeNull();
    engine.apply({ kind: "event", seq: 500, type: "pause", at: now });
    expect(engine.summary(now).currentPaceSecPerKm).toBeNull();
  });

  it("computes the GPS indicator from the last valid fix only", () => {
    const engine = createRunEngine(testRunConfig());
    expect(engine.signal(T0).signal).toBe("searching");
    const fix = (seq: number, second: number, accuracy: number | null): RunFixRecord => ({ kind: "fix", seq, ...stillFix(second, { accuracy }) });
    engine.apply(fix(1, 1, 8));
    expect(engine.signal(T0 + 2000)).toEqual({ signal: "good", accuracyM: 8, lastFixAt: T0 + 1000 });
    engine.apply(fix(2, 2, 35));
    expect(engine.signal(T0 + 3000).signal).toBe("fair");
    engine.apply(fix(3, 3, 60));
    expect(engine.signal(T0 + 4000).signal).toBe("weak");
    engine.apply({ ...fix(4, 4, 5), lat: Number.NaN });
    expect(engine.signal(T0 + 5000).accuracyM).toBe(60);
    expect(engine.signal(T0 + 20_000).signal).toBe("stale");
    expect(engine.status()).toBe("preparing");
  });

  it("counts background interruptions while recording", () => {
    const engine = createRunEngine(testRunConfig());
    createRunLog().event("hidden", T0 - 1000).event("start", T0).event("hidden", T0 + 1000).event("visible", T0 + 2000).event("hidden", T0 + 3000)
      .records.forEach((record) => engine.apply(record));
    const { quality } = engine.summary(T0 + 4000);
    expect(quality.hiddenCount).toBe(2);
    expect(quality.flags).toContain("background_interrupted");
  });

  it("estimates the elevation from accurate altitudes only", () => {
    // Up 30 m over 450 m, then down 30 m
    const hill = ({ trueDistanceM: d }: { trueDistanceM: number }) => (d < 450 ? 100 + d / 15 : 130 - (d - 450) / 15);
    const withAltitude = toFixes(samplePath([line(900, 3)]), { altitude: hill, altitudeAccuracy: 5 });
    const { summary } = replay(simpleRun(withAltitude), testRunConfig());
    expect(summary.elevation.status).toBe("estimated");
    expect(Math.abs((summary.elevation.gainM ?? 0) - 30)).toBeLessThan(3.1);
    expect(Math.abs((summary.elevation.lossM ?? 0) - 30)).toBeLessThan(3.1);
    const inaccurate = toFixes(samplePath([line(900, 3)]), { altitude: hill, altitudeAccuracy: 40 });
    expect(replay(simpleRun(inaccurate), testRunConfig()).summary.elevation).toEqual({ status: "unavailable", gainM: null, lossM: null });
  });

  it("flags few points and counts moving time", () => {
    const sparse = cleanFixes([line(900, 3)]).filter((_, index) => index % 12 === 0);
    const { summary } = replay(simpleRun(sparse), testRunConfig());
    expect(summary.quality.flags).toContain("few_points");
    const dense = replay(simpleRun(cleanFixes([line(900, 3)])), testRunConfig()).summary;
    expect(dense.quality.flags).not.toContain("few_points");
    expect(dense.movingMs).toBeGreaterThan(290_000);
    expect(dense.movingMs).toBeLessThanOrEqual(dense.observedMs);
  });
});

describe("robustness", () => {
  /** Paths of the numbers that are not finite (one assertion per object: an expect per number made the test slow). */
  const nonFinitePaths = (value: unknown, path: string, found: string[] = []): string[] => {
    if (typeof value === "number") {
      if (!Number.isFinite(value)) found.push(path);
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => nonFinitePaths(item, `${path}[${index}]`, found));
    } else if (value && typeof value === "object") {
      Object.entries(value).forEach(([key, item]) => nonFinitePaths(item, `${path}.${key}`, found));
    }
    return found;
  };
  const finiteEverywhere = (value: unknown, path = "summary"): void => {
    expect(nonFinitePaths(value, path)).toEqual([]);
  };
  const nonNegative = (summary: RunSummary) => {
    for (const key of ["elapsedMs", "activeMs", "pausedMs", "observedMs", "unobservedMs", "distanceM"] as const) {
      expect(summary[key]).toBeGreaterThanOrEqual(0);
    }
    if (summary.avgPaceSecPerKm !== null) expect(summary.avgPaceSecPerKm).toBeGreaterThan(0);
    if (summary.currentPaceSecPerKm !== null) expect(summary.currentPaceSecPerKm).toBeGreaterThan(0);
    for (const lap of summary.laps) {
      expect(lap.durationMs).toBeGreaterThanOrEqual(0);
      expect(lap.distanceM).toBeGreaterThanOrEqual(0);
    }
  };

  it("never produces NaN, Infinity or negative values, even for empty or chaotic logs", () => {
    const config = testRunConfig({ weightKg: 70, stepLengthM: 0.8 });
    // Empty logs
    for (const records of [[], [{ kind: "event", seq: 1, type: "start", at: T0 } as RunRecord], [{ kind: "event", seq: 1, type: "finish", at: T0 } as RunRecord]]) {
      const { summary } = replay(records, config);
      finiteEverywhere(summary);
      nonNegative(summary);
    }
    const eventTypes = ["pause", "resume", "auto_pause", "auto_resume", "lap", "hidden", "visible", "restore"] as const;
    for (let seed = 1; seed <= 150; seed++) {
      const prng = createPrng(seed);
      const log = createRunLog();
      let t = T0;
      let lat = 48.85;
      let lon = 2.3;
      log.event("start", t);
      const count = Math.floor(prng() * 60);
      for (let i = 0; i < count; i++) {
        t += Math.floor((prng() - 0.1) * 20_000);
        const roll = prng();
        if (roll < 0.12) {
          const type = eventTypes[Math.floor(prng() * eventTypes.length)];
          log.event(type, t, { since: t - prng() * 30_000, lastSeenAt: t - prng() * 60_000 });
        } else if (roll < 0.2) {
          log.steps(t, Math.floor(prng() * 500), prng() < 0.5 ? "native" : "motion", prng() < 0.1);
        } else {
          lat += (prng() - 0.5) * 0.002;
          lon += (prng() - 0.5) * 0.002;
          const weird = prng();
          log.fix({
            timestamp: weird < 0.03 ? Number.NaN : t,
            receivedAt: t + Math.floor(prng() * 3000),
            lat: weird > 0.97 ? 0 : lat,
            lon: weird > 0.97 ? 0 : lon,
            accuracy: weird < 0.1 ? null : prng() * 90,
            altitude: prng() < 0.5 ? 100 + prng() * 10 : null,
            altitudeAccuracy: prng() < 0.5 ? prng() * 20 : null,
            speed: prng() < 0.5 ? prng() * 5 : null,
            heading: null,
          });
        }
      }
      if (prng() < 0.7) log.event("finish", t + 1000);
      const engine = createRunEngine(config, { manualDistanceM: prng() < 0.5 ? null : prng() * 5000 });
      log.records.forEach((record) => {
        engine.apply(record);
        const live = engine.summary(t);
        finiteEverywhere(live);
        nonNegative(live);
      });
      const { summary, track } = replay(log.records, config);
      finiteEverywhere(summary);
      finiteEverywhere(track, "track");
      nonNegative(summary);
      for (let i = 1; i < track.length; i++) {
        expect(track[i].distanceM).toBeGreaterThanOrEqual(track[i - 1].distanceM);
        expect(track[i].activeMs).toBeGreaterThanOrEqual(track[i - 1].activeMs);
      }
      expect(summary.laps.reduce((sum, lap) => sum + lap.distanceM, 0)).toBeLessThanOrEqual(summary.distanceM + 1e-6);
    }
  });

  it("also survives a treadmill log and a summary asked with a non finite now", () => {
    const engine = createRunEngine(testRunConfig({ mode: "treadmill", weightKg: 70 }), { manualDistanceM: Number.NaN });
    engine.apply({ kind: "event", seq: 1, type: "start", at: T0 });
    finiteEverywhere(engine.summary(Number.NaN));
    finiteEverywhere(engine.summary(Number.POSITIVE_INFINITY));
  });
});
