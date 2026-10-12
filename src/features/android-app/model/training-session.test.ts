import { describe, expect, it } from "vitest";

import { isHiitInProgress, isRunInProgress, PAUSED_SESSION_MAX_AGE_MS, trainingSessionActivity } from "./training-session";

const NOW = Date.parse("2026-10-12T12:00:00Z");
const MINUTE = 60_000;
const DAYS_AGO = NOW - 3 * 24 * 60 * MINUTE;

describe("training session in progress", () => {
  it("counts a run being recorded or saved, paused within the hour, not one prepared or over", () => {
    for (const phase of ["recording", "finishing"] as const) {
      // Whatever its last sign of life: it is going on
      for (const aliveAt of [NOW, DAYS_AGO, null]) {
        expect({ phase, aliveAt, active: isRunInProgress(phase, aliveAt, NOW) }).toEqual({ phase, aliveAt, active: true });
      }
    }
    expect(isRunInProgress("paused", NOW - 5 * MINUTE, NOW)).toBe(true);
    for (const phase of ["idle", "preparing", "acquiring", "finished"] as const) {
      expect({ phase, active: isRunInProgress(phase, NOW, NOW) }).toEqual({ phase, active: false });
    }
  });

  it("counts a HIIT session running, or paused within the hour; not a finished one nor none", () => {
    expect(isHiitInProgress("running", DAYS_AGO, NOW)).toBe(true);
    expect(isHiitInProgress("paused", NOW - 10 * MINUTE, NOW)).toBe(true);
    expect(isHiitInProgress("finished", NOW, NOW)).toBe(false);
    expect(isHiitInProgress(null, NOW, NOW)).toBe(false);
    expect(isHiitInProgress(undefined, undefined, NOW)).toBe(false);
  });

  it("no longer counts a session left paused days ago (restored at every launch), nor one paused over an hour", () => {
    expect(isHiitInProgress("paused", DAYS_AGO, NOW)).toBe(false);
    expect(isRunInProgress("paused", DAYS_AGO, NOW)).toBe(false);
    expect(isHiitInProgress("paused", NOW - PAUSED_SESSION_MAX_AGE_MS + 1, NOW)).toBe(true);
    expect(isHiitInProgress("paused", NOW - PAUSED_SESSION_MAX_AGE_MS, NOW)).toBe(false);
    expect(PAUSED_SESSION_MAX_AGE_MS).toBe(60 * MINUTE);
    // No sign of life to date it, or one that is not a time: not counted
    expect(isRunInProgress("paused", null, NOW)).toBe(false);
    expect(isHiitInProgress("paused", Number.NaN, NOW)).toBe(false);
  });

  it("reads a clock set back (the sign of life ahead of now) by the same hour", () => {
    expect(isHiitInProgress("paused", NOW + 20 * MINUTE, NOW)).toBe(true);
    expect(isHiitInProgress("paused", NOW + 3 * 24 * 60 * MINUTE, NOW)).toBe(false);
  });
});

describe("training session activity for the update message", () => {
  const none = { runPhase: "idle", runAliveAt: null, hiitStatus: null, hiitAliveAt: null } as const;

  it("lets a required update block over a HIIT session left paused days ago, and never looks again", () => {
    expect(trainingSessionActivity({ ...none, hiitStatus: "paused", hiitAliveAt: DAYS_AGO }, NOW)).toEqual({ active: false, recheckAt: null });
    expect(trainingSessionActivity({ ...none, runPhase: "paused", runAliveAt: DAYS_AGO }, NOW)).toEqual({ active: false, recheckAt: null });
  });

  it("keeps a session paused a few minutes ago, and looks again when its hour is over", () => {
    const paused = { ...none, hiitStatus: "paused", hiitAliveAt: NOW - 10 * MINUTE } as const;
    expect(trainingSessionActivity(paused, NOW)).toEqual({ active: true, recheckAt: NOW + 50 * MINUTE });
    // At that moment: no longer counted, nothing more to wait for
    expect(trainingSessionActivity(paused, NOW + 50 * MINUTE)).toEqual({ active: false, recheckAt: null });
    // A run and a HIIT session both paused: the first hour to end
    const both = { ...paused, runPhase: "paused", runAliveAt: NOW - 30 * MINUTE } as const;
    expect(trainingSessionActivity(both, NOW)).toEqual({ active: true, recheckAt: NOW + 30 * MINUTE });
    expect(trainingSessionActivity(both, NOW + 30 * MINUTE)).toEqual({ active: true, recheckAt: NOW + 50 * MINUTE });
  });

  it("counts a running session whatever the time, with nothing to wait for", () => {
    expect(trainingSessionActivity({ ...none, hiitStatus: "running", hiitAliveAt: DAYS_AGO }, NOW)).toEqual({ active: true, recheckAt: null });
    expect(trainingSessionActivity({ ...none, runPhase: "recording" }, NOW)).toEqual({ active: true, recheckAt: null });
    // A stale paused HIIT session next to a run being recorded: the run keeps it active
    expect(trainingSessionActivity({ runPhase: "recording", runAliveAt: null, hiitStatus: "paused", hiitAliveAt: DAYS_AGO }, NOW).active).toBe(true);
    expect(trainingSessionActivity(none, NOW)).toEqual({ active: false, recheckAt: null });
  });
});
