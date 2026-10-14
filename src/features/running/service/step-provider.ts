import { createStepDetector } from "../model/step-detector";
import { createAppStepProvider, createNativeStepProvider, findNativePedometer } from "./native-step-provider";

import type { StepDetector } from "../model/step-detector";
import type { NativePedometerHandle } from "./native-step-provider";

/**
 * Step counting during a run.
 *
 * The web has no access to the phone's native step counter, so the website estimates steps from the accelerometer
 * (DeviceMotion "accelerationIncludingGravity") with model/step-detector.ts: "Pas estimés par les mouvements du
 * téléphone". The store app builds that have the pedometer plugin count with the phone's pedometer instead (source
 * "native", native-step-provider.ts), which keeps counting with the screen locked; the motion estimate stays their
 * fallback (no step sensor, permission refused) and the provider of the older builds.
 *
 * - iOS asks for the motion permission with DeviceMotionEvent.requestPermission(), which must be called inside a user
 *   gesture: the UI calls requestPermission() in the click handler of "Démarrer", then passes the answer to
 *   tracker.start({ motionPermission }).
 * - Desktops usually define DeviceMotionEvent but fire nothing (or null values): hasData() stays false and the tracker
 *   shows the steps as unavailable after STEP_DATA_TIMEOUT_MS.
 * - Motion events stop when the page is hidden; lastDataAt() lets the tracker avoid claiming coverage it does not have.
 *   A native counter goes on counting meanwhile: the tracker samples it without that silence rule, but only closes an
 *   interval with a total known to be complete (an event after the last hide or return of the page, run-tracker.ts),
 *   and a hidden page never past its last event. Its first sample is dated at its origin (originAt()).
 */

export interface StepSupport {
  supported: boolean;
  needsPermission: boolean;
}

export type MotionPermission = "granted" | "denied" | "unsupported";

/** The phone's pedometer (store app), for the setup screen. "prompt": asked at the next start; "denied": motion is used. */
export interface PedometerStatus {
  permission: "granted" | "prompt" | "denied";
}

export interface StepProvider {
  readonly source: "native" | "motion";
  support(): StepSupport;
  /**
   * iOS: DeviceMotionEvent.requestPermission inside a user gesture. "granted" when no permission is needed. In the store
   * app it also asks for the pedometer, and decides which source the next start() counts with.
   */
  requestPermission(): Promise<MotionPermission>;
  /** Store app: the pedometer's status, read without prompting (null: no pedometer, the motion estimate is used). */
  pedometer?(): Promise<PedometerStatus | null>;
  /** Store app: asks for the pedometer ahead of the start ("Préparer le GPS"), once per page. Never rejects. */
  preparePermission?(): Promise<PedometerStatus | null>;
  /** Starts counting from 0; `onSteps` receives the total since this start. Calling it again restarts from 0. */
  start(onSteps: (total: number, at: number) => void): void;
  stop(): void;
  /**
   * At least one devicemotion event with finite accelerationIncludingGravity since start (native counter: at least one
   * measurement of this start; a pedometer that never reports stays without data).
   */
  hasData(): boolean;
  /**
   * Time (ms since epoch) of the last usable motion event since start, null when none. Native counter: up to when its
   * total is known to be complete (its last event, or the end of an exact count asked by catchUp()).
   */
  lastDataAt(): number | null;
  /**
   * Native counter: when its total was 0, the moment its count starts from (iOS: the start of the measurement, its
   * first update brings the steps taken since, screen locked included; Android: its first event, nothing before it is
   * counted). null while unknown. The motion estimate has none: its count starts with its first event.
   */
  originAt?(): number | null;
  cadenceSpm(now: number): number | null;
  /** Current GPS speed (m/s, null when unknown) at `at` (ms since epoch): tells the steps from the strides. */
  speedHint(speedMps: number | null, at: number): void;
  /**
   * Native counter: brings the total up to date before a last sample (finish, pause) or the reference of a resume,
   * through onSteps. `at`: the moment of that sample; `staleSince`: since when the total may lag (the page was hidden
   * or came back after the last event; null: fresh, only iOS's exact count is asked). Null when there is nothing to
   * wait for, and before the first measurement of this start (an exact count never creates the first data: a
   * pedometer that never reports keeps its steps unavailable); the caller bounds the wait.
   */
  catchUp?(at: number, staleSince: number | null): Promise<void> | null;
  /**
   * Native counter that keeps a history (iOS): the exact total of this start at the past moment `end` (an automatic
   * pause dated in the past while the total lags), null when it cannot be told. Null at once when the counter has no
   * history (Android); the caller bounds the wait and writes the answer as a step record (the replay never asks).
   */
  catchUpTo?(end: number): Promise<number | null> | null;
}

/** Without any usable motion event this long after start, steps are unavailable on this device. */
export const STEP_DATA_TIMEOUT_MS = 3_000;

interface MotionEventLike {
  accelerationIncludingGravity: { x: number | null; y: number | null; z: number | null } | null;
  timeStamp?: number;
}

interface DeviceMotionEventConstructor {
  requestPermission?: () => Promise<"granted" | "denied" | string>;
}

export interface MotionEnvironment {
  target: Pick<EventTarget, "addEventListener" | "removeEventListener"> | null;
  deviceMotionEvent: DeviceMotionEventConstructor | null;
  now(): number;
  /** performance.timeOrigin, to turn event.timeStamp into epoch ms; null to use now(). */
  timeOrigin: number | null;
}

function browserMotionEnvironment(): MotionEnvironment {
  const hasWindow = typeof window !== "undefined";
  return {
    target: hasWindow ? window : null,
    deviceMotionEvent:
      hasWindow && "DeviceMotionEvent" in window ? (window.DeviceMotionEvent as unknown as DeviceMotionEventConstructor) : null,
    now: () => Date.now(),
    timeOrigin: typeof performance !== "undefined" && Number.isFinite(performance.timeOrigin) ? performance.timeOrigin : null,
  };
}

/** Event time as epoch ms: the event's own timestamp keeps the real spacing when events are delivered in bursts. */
function eventTime(event: MotionEventLike, env: MotionEnvironment): number {
  const stamp = event.timeStamp;
  if (typeof stamp === "number" && Number.isFinite(stamp) && stamp > 0) {
    // Older engines used epoch ms, current ones a high resolution time relative to the time origin
    if (stamp > 1e12) return stamp;
    if (env.timeOrigin !== null) return env.timeOrigin + stamp;
  }
  return env.now();
}

export function createMotionStepProvider(environment: () => MotionEnvironment = browserMotionEnvironment): StepProvider {
  let detector: StepDetector = createStepDetector();
  let callback: ((total: number, at: number) => void) | null = null;
  let listening: MotionEnvironment | null = null;
  let dataAt: number | null = null;

  const onMotion = (event: Event) => {
    const env = listening;
    if (!env) return;
    const acceleration = (event as unknown as MotionEventLike).accelerationIncludingGravity;
    const x = acceleration?.x;
    const y = acceleration?.y;
    const z = acceleration?.z;
    if (typeof x !== "number" || typeof y !== "number" || typeof z !== "number") return;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    const t = eventTime(event as unknown as MotionEventLike, env);
    dataAt = env.now();
    const released = detector.push({ t, ax: x, ay: y, az: z });
    if (released > 0) callback?.(detector.total(), env.now());
  };

  const detach = () => {
    listening?.target?.removeEventListener("devicemotion", onMotion);
    listening = null;
  };

  return {
    source: "motion",

    support() {
      const env = environment();
      const supported = env.deviceMotionEvent !== null && env.target !== null;
      return { supported, needsPermission: supported && typeof env.deviceMotionEvent?.requestPermission === "function" };
    },

    async requestPermission() {
      const env = environment();
      if (!env.deviceMotionEvent || !env.target) return "unsupported";
      const request = env.deviceMotionEvent.requestPermission;
      if (typeof request !== "function") return "granted";
      try {
        return (await request.call(env.deviceMotionEvent)) === "granted" ? "granted" : "denied";
      } catch {
        // Called outside a user gesture, or refused
        return "denied";
      }
    },

    start(onSteps) {
      detach();
      const env = environment();
      detector = createStepDetector();
      callback = onSteps;
      dataAt = null;
      if (!env.target || !env.deviceMotionEvent) return;
      listening = env;
      env.target.addEventListener("devicemotion", onMotion);
    },

    stop() {
      detach();
      callback = null;
    },

    hasData() {
      return dataAt !== null;
    },

    lastDataAt() {
      return dataAt;
    },

    speedHint(speedMps, at) {
      detector.speedHint(speedMps, at);
    },

    cadenceSpm(now) {
      if (dataAt === null) return null;
      const cadence = detector.cadenceSpm(now);
      return cadence !== null && Number.isFinite(cadence) && cadence > 0 ? cadence : null;
    },
  };
}

/** The store app's pedometer when its build has one (else null), and the motion estimate when the page has DeviceMotionEvent. */
export function selectStepProvider(pedometer: NativePedometerHandle | null, motion: StepProvider | null): StepProvider | null {
  // Website, server render, app builds without the plugin: the motion estimate, exactly as before
  if (!pedometer) return motion;
  return createAppStepProvider(createNativeStepProvider(pedometer), motion);
}

let provider: StepProvider | null | undefined;

/** One provider per page: the pedometer in the store app (motion as its fallback), else motion, else null. */
export function getStepProvider(): StepProvider | null {
  if (typeof window === "undefined") return null;
  if (provider === undefined) {
    provider = selectStepProvider(findNativePedometer(), "DeviceMotionEvent" in window ? createMotionStepProvider() : null);
  }
  return provider;
}
