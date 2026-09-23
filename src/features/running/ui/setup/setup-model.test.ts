import { describe, expect, it } from "vitest";

import { expandPlan } from "../../model/intervals";
import {
  buildRunConfig,
  DEFAULT_SETUP_STATE,
  intervalPlanFromDraft,
  kmText,
  parseDecimalInput,
  parseDistanceGoalM,
  parseDurationGoalMs,
  sanitizeSetupState,
} from "./setup-model";

import type { RunSetupState } from "./setup-model";

const withMode = (mode: RunSetupState["mode"], patch: Partial<RunSetupState> = {}): RunSetupState => ({ ...DEFAULT_SETUP_STATE, mode, ...patch });
const noExtras = { weightKg: null, stepLengthM: null };

describe("parse inputs", () => {
  it("accepts a comma or a dot as decimal separator", () => {
    expect(parseDecimalInput("5,5")).toBe(5.5);
    expect(parseDecimalInput(" 10.25 ")).toBe(10.25);
    expect(parseDecimalInput("42")).toBe(42);
  });

  it("rejects anything that is not a plain positive number", () => {
    for (const text of ["", " ", "5km", "-2", "1e3", "5,5,5", "abc", "Infinity", "NaN", ".5"]) {
      expect(parseDecimalInput(text)).toBeNull();
    }
  });

  it("converts goals and enforces their range", () => {
    expect(parseDistanceGoalM("21,0975")).toBe(21_097.5);
    expect(parseDistanceGoalM("5")).toBe(5_000);
    expect(parseDistanceGoalM("0")).toBeNull();
    expect(parseDistanceGoalM("0.05")).toBeNull();
    expect(parseDistanceGoalM("501")).toBeNull();
    expect(parseDurationGoalMs("30")).toBe(30 * 60_000);
    expect(parseDurationGoalMs("1,5")).toBe(90_000);
    expect(parseDurationGoalMs("0")).toBeNull();
    expect(parseDurationGoalMs("1441")).toBeNull();
  });

  it("writes preset distances as km text that parses back to the same metres", () => {
    for (const meters of [1_000, 21_097.5, 42_195]) expect(parseDistanceGoalM(kmText(meters))).toBe(meters);
  });
});

describe("buildRunConfig", () => {
  it("free run: no goal, no plan, settings kept", () => {
    const result = buildRunConfig(withMode("free"), noExtras);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.goal).toBeNull();
    expect(result.config.intervals).toBeNull();
    expect(result.config.settings).toEqual(DEFAULT_SETUP_STATE.settings);
  });

  it("distance and duration goals", () => {
    const distance = buildRunConfig(withMode("distance_goal", { distanceKm: "10" }), noExtras);
    expect(distance).toMatchObject({ ok: true, config: { goal: { type: "distance", meters: 10_000 } } });
    const duration = buildRunConfig(withMode("duration_goal", { durationMin: "45" }), noExtras);
    expect(duration).toMatchObject({ ok: true, config: { goal: { type: "duration", ms: 45 * 60_000 } } });
  });

  it("reports an invalid goal instead of inventing one", () => {
    expect(buildRunConfig(withMode("distance_goal", { distanceKm: "" }), noExtras)).toEqual({ ok: false, error: "distance_goal" });
    expect(buildRunConfig(withMode("duration_goal", { durationMin: "abc" }), noExtras)).toEqual({ ok: false, error: "duration_goal" });
  });

  it("intervals: 10' warm-up, 6 × (400 m / 1'30), 5' cool-down", () => {
    const result = buildRunConfig(withMode("intervals"), noExtras);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.intervals).toEqual({
      warmup: { type: "time", ms: 600_000 },
      work: { type: "distance", meters: 400 },
      recovery: { type: "time", ms: 90_000 },
      repeats: 6,
      cooldown: { type: "time", ms: 300_000 },
    });
    // warm-up + 6 work + 5 recoveries + cool-down
    expect(expandPlan(result.config.intervals!)).toHaveLength(13);
  });

  it("intervals without warm-up nor cool-down", () => {
    const plan = intervalPlanFromDraft({ ...DEFAULT_SETUP_STATE.intervals, warmupMin: null, cooldownMin: null, repeats: 1 });
    expect(plan.warmup).toBeNull();
    expect(plan.cooldown).toBeNull();
    expect(expandPlan(plan)).toHaveLength(1);
  });

  it("rejects an interval plan the model would not accept", () => {
    const state = withMode("intervals", { intervals: { ...DEFAULT_SETUP_STATE.intervals, repeats: 0 } });
    expect(buildRunConfig(state, noExtras)).toEqual({ ok: false, error: "intervals" });
  });

  it("treadmill: no automatic pause and no automatic laps (no GPS)", () => {
    const state = withMode("treadmill", { settings: { ...DEFAULT_SETUP_STATE.settings, autoPause: true, autoLapMeters: 1000 } });
    const result = buildRunConfig(state, noExtras);
    expect(result).toMatchObject({ ok: true, config: { mode: "treadmill", settings: { autoPause: false, autoLapMeters: null } } });
  });

  it("intervals: no automatic pause (a standing recovery must keep counting), other settings kept", () => {
    const settings = { ...DEFAULT_SETUP_STATE.settings, autoPause: true, autoLapMeters: 1000 as const };
    const result = buildRunConfig(withMode("intervals", { settings }), noExtras);
    expect(result).toMatchObject({ ok: true, config: { mode: "intervals", settings: { autoPause: false, autoLapMeters: 1000 } } });
    // The preference itself is kept for the other modes
    expect(buildRunConfig(withMode("free", { settings }), noExtras)).toMatchObject({ ok: true, config: { settings: { autoPause: true } } });
  });

  it("copies the weight and the step length only when they are valid, never a default", () => {
    const withData = buildRunConfig(withMode("free"), { weightKg: 72.5, stepLengthM: 0.82 });
    expect(withData).toMatchObject({
      ok: true,
      config: { weightKg: 72.5, weightSource: "profile", stepLengthM: 0.82, stepLengthSource: "calibration" },
    });
    const without = buildRunConfig(withMode("free"), noExtras);
    expect(without).toMatchObject({ ok: true, config: { weightKg: null, weightSource: null, stepLengthM: null, stepLengthSource: null } });
    const invalid = buildRunConfig(withMode("free"), { weightKg: Number.NaN, stepLengthM: 4 });
    expect(invalid).toMatchObject({ ok: true, config: { weightKg: null, stepLengthM: null } });
  });
});

describe("sanitizeSetupState", () => {
  it("returns the defaults for garbage", () => {
    expect(sanitizeSetupState(null)).toEqual(DEFAULT_SETUP_STATE);
    expect(sanitizeSetupState("x")).toEqual(DEFAULT_SETUP_STATE);
  });

  it("keeps valid saved values and repairs invalid ones", () => {
    const state = sanitizeSetupState({
      mode: "intervals",
      distanceKm: "12",
      durationMin: 30,
      intervals: { warmupMin: null, workKind: "time", workSeconds: 7, workMeters: 400, recoveryKind: "x", repeats: 999, cooldownMin: 10 },
      settings: { autoPause: true, autoLapMeters: null, voice: "yes", vibrate: false },
    });
    expect(state.mode).toBe("intervals");
    expect(state.distanceKm).toBe("12");
    expect(state.durationMin).toBe(DEFAULT_SETUP_STATE.durationMin);
    expect(state.intervals.warmupMin).toBeNull();
    expect(state.intervals.workKind).toBe("time");
    expect(state.intervals.workSeconds).toBe(DEFAULT_SETUP_STATE.intervals.workSeconds);
    expect(state.intervals.recoveryKind).toBe(DEFAULT_SETUP_STATE.intervals.recoveryKind);
    expect(state.intervals.repeats).toBe(50);
    expect(state.intervals.cooldownMin).toBe(10);
    expect(state.settings).toMatchObject({ autoPause: true, autoLapMeters: null, voice: true, vibrate: false });
  });
});
