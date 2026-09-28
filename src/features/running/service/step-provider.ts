import { createStepDetector } from "../model/step-detector";

import type { StepDetector } from "../model/step-detector";

/**
 * Step counting during a run.
 *
 * The web has no access to the phone's native step counter, so the only implementation estimates steps from the
 * accelerometer (DeviceMotion "accelerationIncludingGravity") with model/step-detector.ts: "Pas estimés par les
 * mouvements du téléphone". A native app would expose the system pedometer here with source "native".
 *
 * - iOS asks for the motion permission with DeviceMotionEvent.requestPermission(), which must be called inside a user
 *   gesture: the UI calls requestPermission() in the click handler of "Démarrer", then passes the answer to
 *   tracker.start({ motionPermission }).
 * - Desktops usually define DeviceMotionEvent but fire nothing (or null values): hasData() stays false and the tracker
 *   shows the steps as unavailable after STEP_DATA_TIMEOUT_MS.
 * - Motion events stop when the page is hidden; lastDataAt() lets the tracker avoid claiming coverage it does not have.
 */

export interface StepSupport {
  supported: boolean;
  needsPermission: boolean;
}

export type MotionPermission = "granted" | "denied" | "unsupported";

export interface StepProvider {
  readonly source: "native" | "motion";
  support(): StepSupport;
  /** iOS: DeviceMotionEvent.requestPermission inside a user gesture. "granted" when no permission is needed. */
  requestPermission(): Promise<MotionPermission>;
  /** Starts counting from 0; `onSteps` receives the total since this start. Calling it again restarts from 0. */
  start(onSteps: (total: number, at: number) => void): void;
  stop(): void;
  /** At least one devicemotion event with finite accelerationIncludingGravity since start. */
  hasData(): boolean;
  /** Time (ms since epoch) of the last usable motion event since start, null when none. */
  lastDataAt(): number | null;
  cadenceSpm(now: number): number | null;
  /** Current GPS speed (m/s, null when unknown) at `at` (ms since epoch): tells the steps from the strides. */
  speedHint(speedMps: number | null, at: number): void;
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

let provider: StepProvider | null | undefined;

/** The motion provider when the browser has DeviceMotionEvent, else null. */
export function getStepProvider(): StepProvider | null {
  if (typeof window === "undefined") return null;
  if (provider === undefined) provider = "DeviceMotionEvent" in window ? createMotionStepProvider() : null;
  return provider;
}
