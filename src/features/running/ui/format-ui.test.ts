import { afterEach, describe, expect, it } from "vitest";

import { createRunner, createTrackerEnv, runConfig, USER } from "../service/test-utils/fake-services";
import { distanceParts } from "../model/format";
import {
  formatAccuracy,
  formatCount,
  formatKmShort,
  formatNumber,
  formatStepLength,
  formatTargetDistance,
  formatTargetTime,
  shownRunDistance,
} from "./format-ui";

import type { TrackerEnv } from "../service/test-utils/fake-services";

const NBSP = String.fromCharCode(0xa0);

describe("format-ui", () => {
  it("formats with the separators of the locale and Latin digits", () => {
    expect(formatNumber(21.1, "fr", 1)).toBe("21,1");
    expect(formatNumber(21.1, "en", 1)).toBe("21.1");
    const arabicIndicDigits = new RegExp(`[${String.fromCharCode(0x660)}-${String.fromCharCode(0x669)}]`);
    expect(formatNumber(1234, "ar")).not.toMatch(arabicIndicDigits);
    expect(formatNumber(1234, "ar").replace(/[^0-9]/g, "")).toBe("1234");
    expect(formatKmShort(42_195, "fr")).toBe(`42,2${NBSP}km`);
    expect(formatKmShort(5_000, "en")).toBe(`5${NBSP}km`);
    expect(formatTargetDistance(400, "fr")).toBe(`400${NBSP}m`);
    expect(formatTargetDistance(1_200, "fr")).toBe(`1,2${NBSP}km`);
    expect(formatTargetTime(45)).toBe(`45${NBSP}s`);
    expect(formatTargetTime(90)).toBe("1:30");
    expect(formatAccuracy(7.6, "fr")).toBe(`±8${NBSP}m`);
    expect(formatStepLength(0.781, "fr")).toBe(`0,78${NBSP}m`);
    expect(formatCount(12_345.4, "en")).toBe("12,345");
  });

  it("shows a dash for anything that cannot be shown", () => {
    for (const value of [null, undefined, Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(formatNumber(value, "fr")).toBe("—");
      expect(formatAccuracy(value, "fr")).toBe("—");
      expect(formatCount(value, "fr")).toBe("—");
      expect(formatStepLength(value, "fr")).toBe("—");
    }
    expect(formatKmShort(Number.NaN, "fr")).toBe("—");
    expect(formatTargetTime(-5)).toBe("—");
  });
});

describe("distance shown for a run in progress or unfinished", () => {
  const envs: TrackerEnv[] = [];
  afterEach(() => {
    for (const env of envs.splice(0)) env.tracker.dispose();
  });

  it("is unavailable, not a measured 0 m, on a treadmill run without distance estimate", async () => {
    const env = createTrackerEnv();
    envs.push(env);
    await env.tracker.prepare(runConfig({ mode: "treadmill", stepLengthM: null }), USER);
    await env.tracker.start();
    await env.clock.advance(10 * 60_000);
    const summary = env.tracker.getSnapshot().summary;
    if (!summary) throw new Error("no summary");
    expect(summary.distanceSource).toBe("none");
    const shown = shownRunDistance(summary, "treadmill");
    expect(shown).toEqual({ meters: null, unmeasured: "treadmill" });
    expect(distanceParts(shown.meters, "fr")).toBeNull();
  });

  it("is unavailable on a GPS run that never got a usable position", async () => {
    const env = createTrackerEnv();
    envs.push(env);
    await env.tracker.prepare(runConfig({ mode: "free" }), USER);
    await env.tracker.start();
    await env.clock.advance(10 * 60_000);
    const summary = env.tracker.getSnapshot().summary;
    if (!summary) throw new Error("no summary");
    expect(summary.distanceSource).toBe("none");
    expect(shownRunDistance(summary, "free")).toEqual({ meters: null, unmeasured: "no_gps_fix" });
  });

  it("shows the live distance once the GPS measures it, 0 m included", async () => {
    const env = createTrackerEnv();
    envs.push(env);
    await env.tracker.prepare(runConfig({ mode: "free" }), USER);
    const runner = createRunner(env.clock, env.location);
    await runner.stand(5);
    await env.tracker.start();
    await runner.stand(3);
    const standing = env.tracker.getSnapshot().summary;
    if (!standing) throw new Error("no summary");
    expect(standing.distanceSource).toBe("gps");
    expect(shownRunDistance(standing, "free")).toEqual({ meters: 0, unmeasured: null });
    await runner.move(60, 3);
    const moving = env.tracker.getSnapshot().summary;
    if (!moving) throw new Error("no summary");
    const shown = shownRunDistance(moving, "free");
    expect(shown.unmeasured).toBeNull();
    expect(shown.meters).toBeGreaterThan(100);
    expect(shown.meters).toBeGreaterThanOrEqual(moving.distanceM);
  });

  it("keeps a manual or step based distance", () => {
    expect(shownRunDistance({ distanceM: 5000, distanceSource: "manual" }, "treadmill")).toEqual({ meters: 5000, unmeasured: null });
    expect(shownRunDistance({ distanceM: 1200, liveDistanceM: 1200, distanceSource: "steps_estimate" }, "treadmill")).toEqual({
      meters: 1200,
      unmeasured: null,
    });
  });
});
