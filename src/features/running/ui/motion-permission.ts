"use client";

import { getStepProvider } from "../service/step-provider";

import type { MotionPermission } from "../service/step-provider";

/**
 * Starting a run (or resuming a recovered one) from a click.
 *
 * iOS only grants the motion sensors through DeviceMotionEvent.requestPermission() called inside the user gesture, so
 * the request is made first, synchronously in the click handler, and its answer is passed to the tracker. Elsewhere no
 * permission is needed and the tracker is called at once (still inside the gesture, which lets it unlock the audio).
 * When the permission dialog delays the start, speech is primed here, inside the gesture, as the tracker would do.
 */

export function motionPermissionNeeded(countSteps: boolean): boolean {
  if (!countSteps) return false;
  const support = getStepProvider()?.support();
  return Boolean(support?.supported && support.needsPermission);
}

function primeSpeech() {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return;
    const primer = new SpeechSynthesisUtterance(" ");
    primer.volume = 0;
    window.speechSynthesis.speak(primer);
  } catch {
    // Announcements then fall back to vibration
  }
}

/** Call it synchronously from the click handler. `start` receives the motion permission (undefined: none needed). */
export function startWithMotionPermission(
  countSteps: boolean,
  start: (permission: MotionPermission | undefined) => Promise<void>,
): Promise<void> {
  const provider = getStepProvider();
  if (!provider || !motionPermissionNeeded(countSteps)) return start(undefined);
  primeSpeech();
  return provider.requestPermission().then((permission) => start(permission));
}
