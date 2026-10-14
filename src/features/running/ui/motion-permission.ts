"use client";

import { getStepProvider } from "../service/step-provider";

import type { MotionPermission } from "../service/step-provider";

import { primeSpeech } from "@/shared/lib/speech/speech";

/**
 * Starting a run (or resuming a recovered one) from a click.
 *
 * iOS only grants the motion sensors through DeviceMotionEvent.requestPermission() called inside the user gesture, so
 * the request is made first, synchronously in the click handler, and its answer is passed to the tracker. Elsewhere no
 * permission is needed and the tracker is called at once (still inside the gesture, which lets it unlock the audio).
 * When the permission dialog delays the start, speech is primed here, inside the gesture, as the tracker would do (the
 * shared primeSpeech: a silent utterance for the web engine only, the iOS app's own engine just lists its voices again
 * and WebKit's synthesizer, which would interrupt the user's music, is never driven there).
 *
 * In the store app the same request also asks for the phone's pedometer (once per page) and picks the step source of
 * the run. For an outdoor run the pedometer is asked earlier, at "Préparer le GPS" (askPedometerPermission), before
 * the location's dialog: two system dialogs are never asked at once, and the start does not wait for a dialog.
 */

export function motionPermissionNeeded(countSteps: boolean): boolean {
  if (!countSteps) return false;
  const support = getStepProvider()?.support();
  return Boolean(support?.supported && support.needsPermission);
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

/** Store app: asks for the pedometer now (null when there is nothing to ask: website, older app, steps off). Never rejects. */
export function askPedometerPermission(countSteps: boolean): Promise<void> | null {
  const provider = countSteps ? getStepProvider() : null;
  if (!provider?.preparePermission) return null;
  return provider
    .preparePermission()
    .catch(() => null)
    .then(() => undefined);
}
