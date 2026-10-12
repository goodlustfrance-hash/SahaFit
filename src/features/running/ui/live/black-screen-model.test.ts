import { describe, expect, it } from "vitest";

import { HOLD_TO_CONFIRM_MS } from "./hold-button";
import {
  BLACK_SCREEN_IDLE_MS,
  BURN_IN_MAX_PX,
  UNLOCK_HOLD_MS,
  autoEnterAllowed,
  blackScreenAvailable,
  burnInOffset,
  createAutoEnterTimer,
} from "./black-screen-model";

/** Manual timers and page visibility (the browser's are only wired in use-black-screen.ts). */
function fakeTimerEnvironment() {
  let now = 0;
  let visible = true;
  const timers = new Map<number, { at: number; callback: () => void }>();
  let counter = 0;
  return {
    setTimeout(callback: () => void, ms: number) {
      timers.set(++counter, { at: now + ms, callback });
      return counter;
    },
    clearTimeout(handle: unknown) {
      timers.delete(handle as number);
    },
    visible: () => visible,
    setVisible(next: boolean) {
      visible = next;
    },
    pending: () => timers.size,
    /** Fires what is due, even on a hidden page (a late timer before its visibilitychange). */
    advance(ms: number) {
      now += ms;
      for (const [id, timer] of [...timers]) {
        if (timer.at > now) continue;
        timers.delete(id);
        timer.callback();
      }
    },
  };
}

describe("black running screen", () => {
  it("goes black by itself only while recording, on the website, on a touch screen, when not already black", () => {
    const base = { phase: "recording" as const, nativeApp: false, coarsePointer: true, locked: false };
    expect(autoEnterAllowed(base)).toBe(true);
    expect(autoEnterAllowed({ ...base, phase: "paused" })).toBe(false);
    expect(autoEnterAllowed({ ...base, phase: "acquiring" })).toBe(false);
    // The store app records the GPS with the screen off: the runner locks the phone instead
    expect(autoEnterAllowed({ ...base, nativeApp: true })).toBe(false);
    // A computer never goes in a pocket
    expect(autoEnterAllowed({ ...base, coarsePointer: false })).toBe(false);
    expect(autoEnterAllowed({ ...base, locked: true })).toBe(false);
  });

  it("is offered while a run is recording or paused on the website, and nowhere else", () => {
    expect(blackScreenAvailable("recording", false)).toBe(true);
    expect(blackScreenAvailable("paused", false)).toBe(true);
    for (const phase of ["idle", "acquiring", "preparing", "finishing", "finished"] as const) expect(blackScreenAvailable(phase, false)).toBe(false);
    expect(blackScreenAvailable("recording", true)).toBe(false);
  });

  it("unlocks with a longer press than the end of a run, and moves the digits within bounds", () => {
    expect(UNLOCK_HOLD_MS).toBeGreaterThan(HOLD_TO_CONFIRM_MS);
    expect(burnInOffset(() => 0)).toEqual({ x: -BURN_IN_MAX_PX.x, y: -BURN_IN_MAX_PX.y });
    expect(burnInOffset(() => 0.5)).toEqual({ x: 0, y: 0 });
    for (let i = 0; i < 200; i++) {
      const { x, y } = burnInOffset();
      expect(Math.abs(x)).toBeLessThanOrEqual(BURN_IN_MAX_PX.x);
      expect(Math.abs(y)).toBeLessThanOrEqual(BURN_IN_MAX_PX.y);
      expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
    }
  });

  it("goes black after the idle time of a visible page, the time starting again at every touch", () => {
    const env = fakeTimerEnvironment();
    let entered = 0;
    const timer = createAutoEnterTimer(() => entered++, env);
    env.advance(BLACK_SCREEN_IDLE_MS - 1_000);
    timer.activity();
    env.advance(BLACK_SCREEN_IDLE_MS - 1_000);
    expect(entered).toBe(0);
    env.advance(1_000);
    expect(entered).toBe(1);
    timer.stop();
    expect(env.pending()).toBe(0);
  });

  it("never goes black while the page is hidden: the runner comes back to the live screen and its banner", () => {
    const env = fakeTimerEnvironment();
    let entered = 0;
    const timer = createAutoEnterTimer(() => entered++, env);
    env.advance(10_000);
    env.setVisible(false);
    timer.visibilityChanged();
    expect(env.pending()).toBe(0);
    env.advance(5 * BLACK_SCREEN_IDLE_MS);
    // Back: a whole idle time again before it goes black
    env.setVisible(true);
    timer.visibilityChanged();
    env.advance(BLACK_SCREEN_IDLE_MS - 1);
    expect(entered).toBe(0);
    env.advance(1);
    expect(entered).toBe(1);

    // A timer that fires on a hidden page before its visibilitychange does nothing either
    const late = fakeTimerEnvironment();
    let lateEntered = 0;
    createAutoEnterTimer(() => lateEntered++, late);
    late.setVisible(false);
    late.advance(BLACK_SCREEN_IDLE_MS);
    expect(lateEntered).toBe(0);
    // ...and a touch on a hidden page arms nothing
    const hidden = fakeTimerEnvironment();
    hidden.setVisible(false);
    const hiddenTimer = createAutoEnterTimer(() => undefined, hidden);
    hiddenTimer.activity();
    expect(hidden.pending()).toBe(0);
  });
});
