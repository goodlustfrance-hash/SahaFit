/**
 * Regression tests of the engine review (run-engine-2): one test per confirmed defect, each on the rule it broke.
 * Synthetic and deterministic like the other engine tests (seeded noise).
 */
import { describe, expect, it } from "vitest";

import { createRunEngine, replay } from "./track-engine";
import { addNoise, createRunLog, mergeRecords, samplePath, simpleRun, T0, testRunConfig, toFixes } from "./test-utils/synthetic-track";
import { createKalmanFilter } from "./kalman";
import { DEFAULT_ENGINE_CONFIG } from "./config";
import { activeKcal, metForSpeed } from "./calories";

import type { RawFix, RunConfig, RunRecord } from "./types";
import type { PathPiece, TimedEvent } from "./test-utils/synthetic-track";

const MIN = 60_000;
const line = (lengthM: number, speedMps: number): PathPiece => ({ kind: "line", lengthM, speedMps });
const stand = (durationMs: number): PathPiece => ({ kind: "stand", durationMs });
const shiftNorth = (fix: RawFix, metres: number): RawFix => ({ ...fix, lat: fix.lat + metres / 111_195 });
const noAutoLaps = (overrides: Partial<RunConfig> = {}) =>
  testRunConfig({ ...overrides, settings: { ...testRunConfig().settings, autoLapMeters: null } });
/** AR(1) noise σ 5 m (ρ 0.9) reported as 8 m: the slow drift of real GPS. */
const noisy = (pieces: PathPiece[], seed: number, sigmaM = 5, accuracy = 8) =>
  toFixes(addNoise(samplePath(pieces), { sigmaM, rho: 0.9, seed }), { accuracy });

describe("stops: the drift of a still phone is never counted, whatever is pressed", () => {
  it("pressing Lap while standing never changes the distance (a lap commits nothing)", () => {
    const still = noisy([stand(10 * MIN)], 5);
    const log = createRunLog();
    log.event("start", T0);
    still.forEach((fix, index) => {
      log.fix(fix);
      if (index > 0 && index % 30 === 0) log.event("lap", fix.timestamp + 500);
    });
    log.event("finish", still[still.length - 1].timestamp);
    const withLaps = replay(log.records, testRunConfig()).summary.distanceM;
    expect(withLaps).toBeCloseTo(replay(simpleRun(still), testRunConfig()).summary.distanceM, 9);
    expect(withLaps).toBeLessThan(25);
  });

  it("standing recoveries of an interval session: the recovery laps get about 0 m and the laps never change the total", () => {
    const pieces: PathPiece[] = [];
    for (let i = 0; i < 5; i++) pieces.push(line(400, 4.5), stand(120_000));
    const fixes = noisy(pieces, 1);
    const repMs = (400 / 4.5) * 1000;
    const events: TimedEvent[] = [{ type: "start", at: T0 }];
    for (let i = 0; i < 5; i++) {
      const repStart = T0 + i * (repMs + 120_000);
      events.push({ type: "lap", at: Math.round(repStart + repMs) + 100 }, { type: "lap", at: Math.round(repStart + repMs + 120_000) - 100 });
    }
    const finish: TimedEvent = { type: "finish", at: fixes[fixes.length - 1].timestamp };
    const { summary } = replay(mergeRecords(fixes, [...events, finish]), noAutoLaps());
    const recoveries = summary.laps.filter((lap, index) => lap.kind === "manual" && index % 2 === 1);
    expect(recoveries).toHaveLength(5);
    for (const lap of recoveries) expect(lap.distanceM).toBeLessThan(3);
    const withoutLaps = replay(mergeRecords(fixes, [{ type: "start", at: T0 }, finish]), noAutoLaps()).summary;
    expect(summary.distanceM).toBeCloseTo(withoutLaps.distanceM, 9);
    expect(Math.abs(summary.distanceM - 2000)).toBeLessThan(40);
  });

  it("finishing 90 s after stopping counts no more than finishing at the stop (the drift of the stop is not flushed)", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const fixes = noisy([line(1000, 3.5), stand(90_000)], seed);
      const runEnd = T0 + Math.round((1000 / 3.5) * 1000);
      const atStop = fixes.filter((fix) => fix.timestamp <= runEnd + 1000);
      const early = replay(mergeRecords(atStop, [{ type: "start", at: T0 }, { type: "finish", at: runEnd + 1000 }]), noAutoLaps()).summary;
      const late = replay(simpleRun(fixes), noAutoLaps()).summary;
      expect(late.distanceM - early.distanceM).toBeLessThan(5);
      expect(Math.abs(late.distanceM - 1000)).toBeLessThan(20);
    }
  });

  it("gives every point of a stop the distance of the arrival, and keeps the metres of the departure", () => {
    const fixes = toFixes(samplePath([line(400, 4), stand(90_000), line(400, 4)]));
    const { summary, track } = replay(simpleRun(fixes), testRunConfig());
    const atStop = track.filter((point) => point.t >= T0 + 101_000 && point.t <= T0 + 189_000).map((point) => point.distanceM);
    expect(Math.max(...atStop) - Math.min(...atStop)).toBeLessThan(0.01);
    // The smoothing rounds a sudden stop: the arrival is a metre or two before it
    expect(Math.abs(atStop[0] - 400)).toBeLessThan(3);
    expect(Math.abs(summary.distanceM - 800)).toBeLessThan(1);
    // 200 s of running (a few seconds of rounding around the stop); the 90 s of the stop are not moving time
    expect(summary.movingMs).toBeLessThan(210_000);
  });
});

describe("live distance: goals and interval phases never lag behind the runner", () => {
  it("reaches the distance run while the runner stands at the target, never decreases, and equals the counted distance at the finish", () => {
    const fixes = toFixes(samplePath([line(400, 4), stand(90_000)]));
    const engine = createRunEngine(testRunConfig({ mode: "intervals" }));
    const log = createRunLog();
    engine.apply(log.event("start", T0).records[0]);
    let previous = 0;
    let lagSeen = false;
    for (const fix of fixes) {
      engine.apply(log.fix(fix));
      const summary = engine.summary(fix.receivedAt);
      const live = summary.liveDistanceM ?? -1;
      expect(live).toBeGreaterThanOrEqual(previous);
      previous = live;
      if (summary.distanceM < live - 15) lagSeen = true;
      // Two seconds after the runner stopped at 400 m, and for the whole stop
      if (fix.timestamp >= T0 + 102_000) {
        expect(live).toBeGreaterThanOrEqual(400 - 0.01);
        expect(live).toBeLessThan(403);
      }
    }
    // The counted distance does lag (chords are committed once their shape is known): that is why the live one exists
    expect(lagSeen).toBe(true);
    engine.apply({ kind: "event", seq: 10_000, type: "finish", at: fixes[fixes.length - 1].receivedAt });
    const final = engine.summary(fixes[fixes.length - 1].receivedAt);
    expect(final.liveDistanceM).toBe(final.distanceM);
  });

  it("with GPS noise, the live distance of a runner standing at 400 m stays within the GPS error of 400 m", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const fixes = noisy([line(400, 4), stand(90_000)], seed, 3, 5);
      const engine = createRunEngine(testRunConfig());
      const log = createRunLog();
      engine.apply(log.event("start", T0).records[0]);
      let previous = 0;
      for (const fix of fixes) {
        engine.apply(log.fix(fix));
        const live = engine.summary(fix.receivedAt).liveDistanceM ?? -1;
        expect(live).toBeGreaterThanOrEqual(previous);
        previous = live;
      }
      expect(Math.abs(previous - 400)).toBeLessThan(12);
    }
  });

  it("the live average pace covers the same interval as the time (steady 5:00/km, no sawtooth)", () => {
    const fixes = toFixes(samplePath([line(1000, 1000 / 300)]));
    const engine = createRunEngine(testRunConfig());
    const log = createRunLog();
    engine.apply(log.event("start", T0).records[0]);
    for (const fix of fixes) {
      engine.apply(log.fix(fix));
      const pace = engine.summary(fix.receivedAt).avgPaceSecPerKm;
      if (fix.timestamp >= T0 + 60_000) expect(Math.abs((pace ?? 0) - 300)).toBeLessThan(6);
    }
  });
});

describe("segment starts: one coarse fix is never counted", () => {
  const clean = () => toFixes(samplePath([line(1000, 3)]));
  const distance = (fixes: RawFix[]) => replay(simpleRun(fixes), testRunConfig()).summary.distanceM;

  it("a coarse first fix (40 m off, accuracy 50 m) is not the anchor of the distance", () => {
    expect(Math.abs(distance(clean().map((fix, i) => (i === 0 ? { ...shiftNorth(fix, 40), accuracy: 50 } : fix))) - 1000)).toBeLessThan(5);
  });

  it("a coarse second fix (40 m off, accuracy 50 m) weighs by its accuracy, at the start and after a gap", () => {
    expect(Math.abs(distance(clean().map((fix, i) => (i === 1 ? { ...shiftNorth(fix, 40), accuracy: 50 } : fix))) - 1000)).toBeLessThan(2);
    const withGap = clean().filter((_, i) => i < 160 || i >= 180);
    const afterGap = withGap.findIndex((fix) => fix.timestamp >= T0 + 180_000);
    const poor = withGap.map((fix, i) => (i === afterGap + 1 ? { ...shiftNorth(fix, 40), accuracy: 50 } : fix));
    expect(Math.abs(distance(poor) - distance(withGap))).toBeLessThan(1);
    // The filter itself: reset at a 5 m fix, then a 50 m fix 40 m away barely moves it
    const filter = createKalmanFilter({ accelerationNoise: DEFAULT_ENGINE_CONFIG.kalmanAccelerationNoise, defaultAccuracyM: 30 });
    filter.reset(0, 0, 0, 5);
    expect(filter.update(3, 40, 1000, 50).y).toBeLessThan(10);
  });
});

describe("fix validation", () => {
  it("never trusts a reported accuracy of 0 m as a perfect fix (standing 10 min stays under 25 m)", () => {
    const still = toFixes(addNoise(samplePath([stand(10 * MIN)]), { sigmaM: 3, seed: 11 }), { accuracy: 0 });
    expect(replay(simpleRun(still), testRunConfig()).summary.distanceM).toBeLessThan(25);
  });

  it("one fix stamped 20 s in the future does not shift the next ones: no gap, no clock adjustment, one segment", () => {
    const fixes = toFixes(samplePath([line(1000, 1000 / 300)]));
    fixes[100] = { ...fixes[100], timestamp: fixes[100].timestamp + 20_000 };
    const { summary, statuses } = replay(simpleRun(fixes), testRunConfig());
    expect(summary.segments).toHaveLength(1);
    expect(summary.gaps).toEqual([]);
    expect(summary.quality.clockAdjustments).toBe(0);
    expect(summary.observedMs).toBe(300_000);
    expect([...statuses.values()].filter((status) => status !== "accepted").length).toBeLessThanOrEqual(1);
  });

  it("an invalid or cached fix received after the finish changes nothing", () => {
    const fixes = toFixes(samplePath([line(600, 3)]));
    const records = simpleRun(fixes);
    const finished = replay(records, testRunConfig()).summary;
    const late = createRunLog(records.length + 1);
    late.fix({ ...fixes[10], lat: Number.NaN, receivedAt: fixes[fixes.length - 1].receivedAt + 1000 });
    late.fix({ ...fixes[20], receivedAt: fixes[fixes.length - 1].receivedAt + 2000 });
    expect(replay([...records, ...late.records], testRunConfig()).summary).toEqual(finished);
  });

  it("after a restore, a fix timed inside the interruption is not recorded: observed and unobserved never overlap", () => {
    const fixes = toFixes(samplePath([line(900, 3)]));
    const log = createRunLog();
    log.event("start", T0);
    for (const fix of fixes.filter((fix) => fix.timestamp <= T0 + 100_000)) log.fix(fix);
    log.event("restore", T0 + 112_000, { lastSeenAt: T0 + 100_200 });
    // First callback after the reload: the cached position of 108 s, then fresh fixes from 113 s
    log.fix({ ...fixes[108], receivedAt: T0 + 112_300 });
    for (const fix of fixes.filter((fix) => fix.timestamp >= T0 + 113_000)) log.fix(fix);
    log.event("finish", T0 + 300_000);
    const { summary } = replay(log.records, testRunConfig());
    expect(summary.segments[1].startT).toBeGreaterThanOrEqual(T0 + 112_000);
    expect(summary.observedMs + summary.unobservedMs).toBeLessThanOrEqual(summary.activeMs);
  });
});

describe("clock", () => {
  it("summary(now) corrects `now` like the records: the timer keeps pace and the finish does not jump", () => {
    const setBack = 5 * MIN;
    const engine = createRunEngine(testRunConfig());
    const log = createRunLog().event("start", T0).event("lap", T0 + 10 * MIN).event("hidden", T0 + 12 * MIN - setBack);
    log.records.forEach((record) => engine.apply(record));
    const at = (realMs: number) => engine.summary(T0 + realMs - setBack).elapsedMs;
    expect(at(14 * MIN) - at(13 * MIN)).toBe(MIN);
    const before = at(20 * MIN - 1000);
    engine.apply({ kind: "event", seq: 99, type: "finish", at: T0 + 20 * MIN - setBack });
    expect(at(20 * MIN) - before).toBe(1000);
  });

  it("a clock set back by 1 h before a pause keeps the real elapsed and active time and the pace", () => {
    const HOUR = 3_600_000;
    // The system clock goes back 1 h at 200 s: every record written after that is stamped 1 h early
    const stamp = (real: number) => (real >= T0 + 200_000 ? real - HOUR : real);
    const fixes = toFixes(samplePath([line(1500, 3)])).filter((fix) => fix.timestamp <= T0 + 300_000 || fix.timestamp >= T0 + 360_000);
    const real = mergeRecords(fixes, [
      { type: "start", at: T0 },
      { type: "pause", at: T0 + 300_000 },
      { type: "resume", at: T0 + 360_000 },
      { type: "finish", at: T0 + 500_000 },
    ]);
    const records = real.map((record): RunRecord => {
      if (record.kind === "fix") return { ...record, timestamp: stamp(record.timestamp), receivedAt: stamp(record.receivedAt) };
      return record.kind === "event" ? { ...record, at: stamp(record.at) } : record;
    });
    const { summary } = replay(records, testRunConfig());
    expect(summary.quality.flags).toContain("clock_adjusted");
    expect(Math.abs(summary.elapsedMs - 500_000)).toBeLessThan(2_000);
    expect(Math.abs(summary.activeMs - 440_000)).toBeLessThan(2_000);
    expect(Math.abs((summary.avgPaceSecPerKm ?? 0) - 1000 / 3)).toBeLessThan(5);
  });
});

describe("pauses and laps", () => {
  it("a pause spent in a train (6 km in 6 min) is not a gap in the active time: not partial, laps complete", () => {
    const before = toFixes(samplePath([line(1200, 3)]));
    const pauseAt = before[before.length - 1].timestamp;
    const resumeAt = pauseAt + 6 * MIN;
    // The train went 6 km north during the pause
    const after = toFixes(samplePath([line(1200, 3)], { startTime: resumeAt })).map((fix) => shiftNorth({ ...fix, lon: fix.lon }, 6000));
    const records = mergeRecords([...before, ...after], [
      { type: "start", at: T0 },
      { type: "pause", at: pauseAt },
      { type: "resume", at: resumeAt },
      { type: "finish", at: after[after.length - 1].timestamp },
    ]);
    const { summary } = replay(records, testRunConfig({ weightKg: 70 }));
    expect(summary.gaps).toEqual([]);
    expect(summary.quality.flags).not.toContain("partial");
    expect(summary.calories.status).toBe("estimated");
    expect(Math.abs(summary.distanceM - 2400)).toBeLessThan(5);
    expect(summary.laps.filter((lap) => lap.kind === "auto").every((lap) => lap.complete)).toBe(true);
  });

  it("a manual lap takes its distance at the moment of the press, like its time", () => {
    const fixes = toFixes(samplePath([line(900, 1000 / 300)]));
    const records = mergeRecords(fixes, [
      { type: "start", at: T0 },
      { type: "lap", at: T0 + 100_800 },
      { type: "finish", at: T0 + 270_000 },
    ]);
    const { summary } = replay(records, noAutoLaps());
    expect(summary.laps[0].durationMs).toBe(100_800);
    expect(Math.abs(summary.laps[0].distanceM - 336)).toBeLessThan(1);
    expect(Math.abs((summary.laps[0].paceSecPerKm ?? 0) - 300)).toBeLessThan(2);
  });
});

describe("calories and steps", () => {
  it("prices a steady noisy walk close to the Compendium value (no bias from short chords)", () => {
    const speed = 1.2;
    const durationMs = 20 * MIN;
    let error = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const samples = addNoise(samplePath([line((speed * durationMs) / 1000, speed)]), { sigmaM: 3, rho: 0.9, seed });
      const fixes = toFixes(samples, { accuracy: 3 });
      const kcal = replay(simpleRun(fixes), testRunConfig({ weightKg: 70 })).summary.calories.activeKcal ?? 0;
      error += (kcal / activeKcal(metForSpeed(speed), 70, durationMs) - 1) / 10;
    }
    expect(Math.abs(error)).toBeLessThan(0.08);
  });

  it("counts the steps between data.since of an automatic restart and its event", () => {
    const s = (seconds: number) => T0 + seconds * 1000;
    // As the tracker writes it: no sample while paused, then the pedometer's sample dated `since` right after the
    // event (an ordinary one; the baseline written before run-engine-5 counts the same, nothing being carried here)
    for (const baseline of [false, true]) {
      const log = createRunLog();
      log.event("start", s(0)).steps(s(0), 0, "native", true);
      for (let t = 5; t <= 60; t += 5) log.steps(s(t), 3 * t);
      log.steps(s(66), 180).event("auto_pause", s(66), { since: s(60) });
      log.event("auto_resume", s(93), { since: s(90) }).steps(s(90), 180, "native", baseline).steps(s(93), 189);
      for (let t = 95; t <= 120; t += 5) log.steps(s(t), 180 + 3 * (t - 90));
      log.event("finish", s(120));
      expect(replay(log.records, testRunConfig()).summary.steps.count).toBe(270);
    }
  });
});
