import type { RunTrackerPhase } from "../../service/run-tracker";

/**
 * Rules of the black running screen (black-screen.tsx), kept apart from React so that they are tested.
 *
 * A browser stops the GPS of a page when the screen goes off: the black screen keeps it on (the tracker holds the wake
 * lock while it is locked, whatever "Garder l'écran allumé" says), safe in a pocket (every touch is ignored) and cheap
 * on an OLED screen (black pixels are off).
 */

/** A recording run with no touch for this long goes black by itself (website on a touch screen only). */
export const BLACK_SCREEN_IDLE_MS = 20_000;
/** Holding the lock control this long unlocks: longer than the end of a run (1.2 s), never a touch in a pocket. */
export const UNLOCK_HOLD_MS = 1_500;
/** The numbers move this often, within BURN_IN_MAX_PX of the centre, so that no pixel stays lit for the whole run. */
export const BURN_IN_SHIFT_MS = 60_000;
export const BURN_IN_MAX_PX = { x: 12, y: 28 } as const;
/** The unlock hint stays this long after a touch. */
export const UNLOCK_HINT_MS = 3_000;

export interface AutoEnterInput {
  phase: RunTrackerPhase;
  /** The store app records the GPS with the screen off: the runner simply locks the phone. */
  nativeApp: boolean;
  /** (pointer: coarse): a phone or a tablet, which goes in a pocket. Never on a computer. */
  coarsePointer: boolean;
  locked: boolean;
}

/** The idle timer of the automatic black screen runs only in these conditions. */
export function autoEnterAllowed({ phase, nativeApp, coarsePointer, locked }: AutoEnterInput): boolean {
  return phase === "recording" && !nativeApp && coarsePointer && !locked;
}

export interface AutoEnterTimerEnvironment {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  /** document.visibilityState === "visible" */
  visible(): boolean;
}

export interface AutoEnterTimer {
  /** A touch or a key press: the idle time starts again. */
  activity(): void;
  /** The page was hidden or shown again. */
  visibilityChanged(): void;
  stop(): void;
}

/**
 * The idle timer of the automatic black screen: BLACK_SCREEN_IDLE_MS after the last touch, key press or return of the
 * page. It does not run while the page is hidden (the screen is off, another app is in front): the runner who comes
 * back finds the live screen and its interruption banner, never a black screen to unlock first.
 */
export function createAutoEnterTimer(onIdle: () => void, environment: AutoEnterTimerEnvironment): AutoEnterTimer {
  let handle: unknown = null;
  const stop = () => {
    if (handle !== null) environment.clearTimeout(handle);
    handle = null;
  };
  const restart = () => {
    stop();
    if (!environment.visible()) return;
    handle = environment.setTimeout(() => {
      handle = null;
      // A timer of a hidden page may still fire late (no visibilitychange yet): never black behind the runner's back
      if (environment.visible()) onIdle();
    }, BLACK_SCREEN_IDLE_MS);
  };
  restart();
  return { activity: restart, visibilityChanged: restart, stop };
}

/** The black screen is only offered (and only stays) while a run is recording or paused, on the website. */
export function blackScreenAvailable(phase: RunTrackerPhase, nativeApp: boolean): boolean {
  return !nativeApp && (phase === "recording" || phase === "paused");
}

/** A new position of the numbers, at most BURN_IN_MAX_PX from the centre in each direction (whole pixels). */
export function burnInOffset(random: () => number = Math.random): { x: number; y: number } {
  const pick = (max: number) => Math.round((random() * 2 - 1) * max);
  return { x: pick(BURN_IN_MAX_PX.x), y: pick(BURN_IN_MAX_PX.y) };
}
