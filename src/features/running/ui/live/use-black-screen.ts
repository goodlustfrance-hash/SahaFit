"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { getRunTracker } from "../../service/run-tracker";
import { autoEnterAllowed, blackScreenAvailable, createAutoEnterTimer } from "./black-screen-model";

import type { RunTrackerPhase } from "../../service/run-tracker";

type FullscreenRoot = HTMLElement & { requestFullscreen?: (options?: FullscreenOptions) => Promise<void> };

/** Full screen when the browser offers it (Chrome on Android: no address bar to touch in a pocket). Never required. */
function requestFullscreen(): boolean {
  try {
    const root = document.documentElement as FullscreenRoot;
    if (typeof root.requestFullscreen !== "function" || document.fullscreenElement) return false;
    // Refused without a user gesture (automatic black screen): the black screen works the same
    root.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

function exitFullscreen() {
  try {
    if (document.fullscreenElement && typeof document.exitFullscreen === "function") void document.exitFullscreen().catch(() => undefined);
  } catch {
    // nothing to leave
  }
}

const coarsePointer = () => {
  try {
    return typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
};

/**
 * State of the black running screen: entered from its button (in the gesture: full screen allowed) or by itself after
 * BLACK_SCREEN_IDLE_MS without a touch or a key press while recording on a touch screen (website only), left by holding
 * the lock control, and left by itself when the run is no longer recording or paused. The idle timer starts again at
 * every touch, key press and return of the page, and stops while the page is hidden (createAutoEnterTimer).
 * While it is locked the tracker holds the screen wake lock, even with "Garder l'écran allumé" off (holdScreen): the
 * screen it keeps on is what keeps a browser's GPS on. The setting itself never changes.
 */
export function useBlackScreen(phase: RunTrackerPhase, nativeApp: boolean) {
  const [locked, setLocked] = useState(false);
  const enteredFullscreen = useRef(false);
  const holdingScreen = useRef(false);
  const available = blackScreenAvailable(phase, nativeApp);

  const enter = useCallback(() => {
    // First, in the gesture of the button: the wake lock request has the best chance there
    getRunTracker().holdScreen(true);
    holdingScreen.current = true;
    enteredFullscreen.current = requestFullscreen();
    setLocked(true);
  }, []);

  const unlock = useCallback(() => {
    if (holdingScreen.current) getRunTracker().holdScreen(false);
    holdingScreen.current = false;
    if (enteredFullscreen.current) exitFullscreen();
    enteredFullscreen.current = false;
    setLocked(false);
  }, []);

  /** A touch on the black screen is a gesture: the full screen an automatic entry could not get is asked for then. */
  const touched = useCallback(() => {
    if (requestFullscreen()) enteredFullscreen.current = true;
  }, []);

  // The run ended or the live screen changed: never stay locked over something else
  useEffect(() => {
    if (!available && locked) unlock();
  }, [available, locked, unlock]);

  // Leaving the live screen while locked (no touch can do it, a reload or a run ended elsewhere can): full screen and
  // wake lock too (the setting decides again)
  useEffect(
    () => () => {
      if (holdingScreen.current) getRunTracker().holdScreen(false);
      holdingScreen.current = false;
      if (enteredFullscreen.current) exitFullscreen();
    },
    [],
  );

  const autoEnter = autoEnterAllowed({ phase, nativeApp, coarsePointer: typeof window !== "undefined" && coarsePointer(), locked });
  useEffect(() => {
    if (!autoEnter) return;
    const timer = createAutoEnterTimer(enter, {
      setTimeout: (callback, ms) => window.setTimeout(callback, ms),
      clearTimeout: (handle) => window.clearTimeout(handle as number),
      visible: () => document.visibilityState === "visible",
    });
    const options = { capture: true, passive: true } as const;
    document.addEventListener("pointerdown", timer.activity, options);
    document.addEventListener("keydown", timer.activity, options);
    document.addEventListener("visibilitychange", timer.visibilityChanged);
    return () => {
      timer.stop();
      document.removeEventListener("pointerdown", timer.activity, options);
      document.removeEventListener("keydown", timer.activity, options);
      document.removeEventListener("visibilitychange", timer.visibilityChanged);
    };
  }, [autoEnter, enter]);

  return { available, locked, enter, unlock, touched };
}
