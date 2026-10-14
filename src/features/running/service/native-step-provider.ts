import { Capacitor, registerPlugin } from "@capacitor/core";

import type { PluginListenerHandle } from "@capacitor/core";
import type { NativePlatform } from "@/shared/lib/native/native-app";
import type { MotionPermission, PedometerStatus, StepProvider, StepSupport } from "./step-provider";

import { nativePlatform } from "@/shared/lib/native/native-app";

/**
 * The phone's pedometer in the store app (@capgo/capacitor-pedometer 8.0.43): Android's step counter
 * (TYPE_STEP_COUNTER, permission "Activité physique") and iOS's CMPedometer (permission "Mouvements et forme"). It
 * keeps counting with the screen locked, which the motion estimate of the web view cannot do (its events stop).
 *
 * - Only in an app build that has the plugin: the app opens the live site, so the builds made before it (APK 1.1.1,
 *   iOS 1.0.0) load this code too and keep the motion estimate. The plugin is reached with
 *   registerPlugin("CapacitorPedometer"), exactly what the package's entry does, without importing the package (a
 *   local interface of the calls made here).
 * - Capacitor's plugin proxy answers every property, "then" included: a promise resolved with it never settles
 *   (native-push.ts). The plugin is kept in a closure and only its methods' results are returned.
 * - Android: numberOfSteps counts from the first event after startMeasurementUpdates() (originAt(): that event, 0
 *   steps). The plugin as published stops listening while the activity is paused (screen locked) without resetting
 *   that origin, so the first event after the return brings every step counted meanwhile; the app's build patches it
 *   to keep listening (events reach the page in the background, until the system stops delivering them), and to flush
 *   the step counter every 5 s while it counts: some phones hold its events while the screen is off and deliver them
 *   in batches minutes apart (seen on a real walk, the GPS service running). Nothing here relies on that patch: the
 *   tracker only closes an interval with a total known to be complete after the last hide or return of the page, and a
 *   hidden page never past the last event (lastDataAt()). getMeasurement() only repeats the last event: before a last
 *   sample the provider waits for an event newer than that moment (catchUp), and it keeps no history (no catchUpTo).
 *   The builds whose patch has flush() do not wait for a step: catchUp asks it, the sensor delivers the events it held
 *   (they reach the page before the answer), and a flushed answer tells the moment it was asked (requestedAt, never
 *   later than now here): the total is complete up to then (lastDataAt(), and a callback dated there unless an event
 *   since told more). An answer { flushed: false } (no completion in time, or it could not be asked) leaves the wait
 *   to the next event. The older builds lack it: the proxy answers every property, so it is called, and its rejection
 *   (or no promise) marks it unsupported for the page, never asked again.
 * - iOS: CMPedometer counts from the start of the measurement (originAt(): its startDate), its first update included
 *   when it comes late (screen locked before it). Updates are paused in the background and lag 2 to 3 s on a visible
 *   page; getMeasurement({ start, end }) gives the exact count of any past interval: catchUp() asks it before a last
 *   sample or the reference of a resume (the total is then known up to that moment), catchUpTo() for a past moment
 *   (an automatic pause dated in the past).
 * - hasData(): at least one measurement of this start (an event, or an exact count asked after one). A pedometer that
 *   never reports stays without data, and the tracker shows the steps as unavailable (STEP_DATA_TIMEOUT_MS): catchUp()
 *   asks nothing before the first measurement, so an exact count never turns such a run into a measured one.
 * - The pedometer belongs to the app, not to the page: after a reload of the web view it may still run with its old
 *   origin, so start() always stops it first, and the events of an earlier start (their startDate) are ignored.
 * - The permission is asked once per page: after a refusal the run uses the motion estimate, without a new dialog,
 *   until the app is opened again. A "granted" answer of requestPermissions() is trusted for the page (unless
 *   checkPermissions() says "denied"): Android 7 to 9 (minSdk 24) have no such runtime permission, checkPermissions()
 *   answers "prompt" forever there while requestPermissions() answers "granted" without a dialog. On those versions
 *   (user agent "Android 7/8/9") "prompt" already reads as granted: nothing is asked, nothing is explained.
 */

export const PEDOMETER_PLUGIN = "CapacitorPedometer";

export type PedometerPermissionState = "prompt" | "prompt-with-rationale" | "granted" | "denied";

export interface PedometerMeasurement {
  /** Steps since startMeasurementUpdates(), or in the queried interval. */
  numberOfSteps?: number;
  /** ms since epoch: when the measurement began (the start of the updates). */
  startDate?: number;
  endDate?: number;
  /** iOS only: steps per second. */
  currentCadence?: number;
}

/** flush() of the patched plugin (Android). */
export interface PedometerFlush {
  /** Every step the sensor had reported by `requestedAt` was delivered (as events, before this answer). */
  flushed: boolean;
  /** ms since epoch: when the flush was asked (with flushed only). */
  requestedAt?: number;
}

/** The plugin calls this module makes (its package is never imported, see above). */
export interface NativePedometer {
  isAvailable(): Promise<{ stepCounting: boolean }>;
  checkPermissions(): Promise<{ activityRecognition: PedometerPermissionState }>;
  requestPermissions(): Promise<{ activityRecognition: PedometerPermissionState }>;
  startMeasurementUpdates(): Promise<void>;
  stopMeasurementUpdates(): Promise<void>;
  /** iOS: both bounds required (ms since epoch). */
  getMeasurement(options?: { start?: number; end?: number }): Promise<PedometerMeasurement>;
  addListener(eventName: "measurement", listener: (event: PedometerMeasurement) => void): Promise<PluginListenerHandle>;
  /**
   * Android, the app builds whose patch has it (docs/app-android.md): the sensor delivers the events it holds, then
   * the answer (flushed: false after `timeoutMs` without completion, 1 500 ms by default, or when it cannot be asked).
   * Optional: the older builds lack it, which only calling it tells (see above).
   */
  flush?(options?: { timeoutMs?: number }): Promise<PedometerFlush>;
}

export interface NativePedometerHandle {
  platform: NativePlatform;
  plugin: NativePedometer;
}

/** What the lookup asks (the app and Capacitor by default, a test's answers otherwise). */
export interface NativePedometerLookup {
  /** The store app's platform, null outside it (the website, the server render). */
  platform?: () => NativePlatform | null;
  /** The app build has the plugin's native side (Capacitor.isPluginAvailable). */
  pluginAvailable?: (name: string) => boolean;
  register?: () => NativePedometer;
}

const registerPedometer = (): NativePedometer => registerPlugin<NativePedometer>(PEDOMETER_PLUGIN);
const capacitorHasPlugin = (name: string) => Capacitor.isPluginAvailable(name);

/** The app's pedometer, or null: the website, the server render, or an app build without the plugin. Never throws. */
export function findNativePedometer({
  platform = nativePlatform,
  pluginAvailable = capacitorHasPlugin,
  register = registerPedometer,
}: NativePedometerLookup = {}): NativePedometerHandle | null {
  try {
    const app = platform();
    if (app === null || !pluginAvailable(PEDOMETER_PLUGIN)) return null;
    return { platform: app, plugin: register() };
  } catch {
    return null;
  }
}

/** Without an event for this long the runner is not stepping (and a following jump is no rhythm: screen locked). */
const CADENCE_SILENCE_MS = 5_000;
/** Events kept for the cadence of Android (iOS reports its own). */
const CADENCE_WINDOW_MS = 10_000;
const CADENCE_MIN_SPAN_MS = 3_000;
/** Above this, a computed cadence is a burst of delayed events, not a rhythm. */
const MAX_CADENCE_SPM = 300;
/** An event whose measurement began this long before start() belongs to an earlier start (a reload of the page). */
const START_TOLERANCE_MS = 1_000;
/** ACTIVITY_RECOGNITION is a runtime permission from Android 10 (API 29) on. */
const ANDROID_ACTIVITY_PERMISSION_VERSION = 10;
/** How long the plugin waits for a flush's completion: within the tracker's bound of a catch-up (STEP_CATCH_UP_MS). */
const FLUSH_TIMEOUT_MS = 1_000;

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** Major Android version of a user agent ("… Android 9; …" → 9), null when it names none. */
export function androidMajorVersion(userAgent: string | null | undefined): number | null {
  const match = typeof userAgent === "string" ? /\bAndroid (\d+)/.exec(userAgent) : null;
  return match ? Number(match[1]) : null;
}

const browserUserAgent = (): string | null => (typeof navigator === "undefined" ? null : navigator.userAgent);

export interface NativeStepProvider extends StepProvider {
  readonly source: "native";
  /** isAvailable().stepCounting, asked once; false when the plugin fails. */
  available(): Promise<boolean>;
  /** Status for the setup screen, read without prompting (null: no usable pedometer). */
  pedometer(): Promise<PedometerStatus | null>;
  /** The permission as last read in this page (null: not read yet). */
  knownPermission(): PedometerStatus["permission"] | null;
  /** start() could not start the pedometer (permission withdrawn, sensor refused): the app provider falls back to motion. */
  onStartFailure(listener: (() => void) | null): void;
}

export function createNativeStepProvider(
  handle: NativePedometerHandle,
  options: { now?: () => number; userAgent?: string | null } = {},
): NativeStepProvider {
  const { plugin, platform } = handle;
  const now = options.now ?? Date.now;
  const androidVersion = platform === "android" ? androidMajorVersion(options.userAgent === undefined ? browserUserAgent() : options.userAgent) : null;
  /** Android 7 to 9: the step counter needs no permission (see above). */
  const noRuntimePermission = androidVersion !== null && androidVersion < ANDROID_ACTIVITY_PERMISSION_VERSION;

  let availability: Promise<boolean> | null = null;
  let stepCounting: boolean | null = null;
  /** The dialog of this page (null: not shown yet), and whether it was answered. */
  let asked: Promise<PedometerStatus["permission"]> | null = null;
  let answered = false;
  /** requestPermissions() answered "granted" in this page: trusted over checkPermissions()' "prompt" (see above). */
  let trusted = false;
  let known: PedometerStatus["permission"] | null = null;

  let generation = 0;
  let callback: ((total: number, at: number) => void) | null = null;
  let failure: (() => void) | null = null;
  let listener: Promise<PluginListenerHandle> | null = null;
  let requestedAt = 0;
  /** startMeasurementUpdates() resolved, or an event of this start came: the counter runs (catchUp may ask it). */
  let running = false;
  /** A measurement of this start came (hasData). */
  let received = false;
  let total = 0;
  /** The last event of this start (the cadence). */
  let dataAt: number | null = null;
  /** Up to when the total is known to be complete: the last event, or the end of an exact count (lastDataAt). */
  let knownAt: number | null = null;
  /** When the native measurement began (its startDate), for the iOS query and its origin. */
  let measuredFrom: number | null = null;
  /** The first event of this start: Android's origin (its count starts there). */
  let firstAt: number | null = null;
  let recent: Array<{ at: number; total: number }> = [];
  let reportedCadence: { spm: number; at: number } | null = null;
  let waiters: Array<() => void> = [];
  /** flush() rejected (or gave no promise): an app build without it, never asked again in this page. */
  let flushUnsupported = false;

  const wake = () => {
    const pending = waiters;
    waiters = [];
    for (const resolve of pending) resolve();
  };

  const probe = (): Promise<boolean> => {
    availability ??= plugin.isAvailable().then(
      (result) => result?.stepCounting === true,
      () => false,
    );
    return availability.then((value) => {
      stepCounting = value;
      return value;
    });
  };

  const readPermission = (): Promise<PedometerStatus["permission"]> =>
    plugin.checkPermissions().then(
      ({ activityRecognition }) => {
        if (activityRecognition === "granted") return "granted";
        if (activityRecognition === "denied") {
          trusted = false;
          return "denied";
        }
        // Android 7 to 9, or granted by the dialog of this page: checkPermissions() may keep saying "prompt"
        if (noRuntimePermission || trusted) return "granted";
        // Refused in this page: no new dialog until the app is opened again (see above)
        if (answered) return "denied";
        return "prompt";
      },
      () => "denied" as const,
    );

  /** Asks the permission once per page; later calls wait for that answer, then only read it. */
  const ask = async (): Promise<PedometerStatus["permission"]> => {
    if (asked) {
      await asked;
      return readPermission();
    }
    const state = await readPermission();
    if (state !== "prompt") return state;
    asked ??= plugin
      .requestPermissions()
      .then(
        ({ activityRecognition }): PedometerStatus["permission"] => {
          if (activityRecognition !== "granted") return "denied";
          trusted = true;
          return "granted";
        },
        () => "denied" as const,
      )
      .finally(() => {
        answered = true;
      });
    return asked;
  };

  const remember = (permission: PedometerStatus["permission"]) => {
    known = permission;
    return permission;
  };

  const onMeasurement = (current: number, event: PedometerMeasurement) => {
    if (current !== generation) return;
    // An event of a pedometer started before this start (earlier page) counts from another origin
    const fresh = finite(event?.startDate) ? event.startDate >= requestedAt - START_TOLERANCE_MS : running;
    if (!fresh) return;
    const steps = event.numberOfSteps;
    if (!finite(steps) || steps < 0) return;
    const at = now();
    running = true;
    received = true;
    if (finite(event.startDate)) measuredFrom = event.startDate;
    firstAt ??= at;
    // A silence (standing, or the screen locked) then a jump: not a rhythm, the cadence starts again from it
    const previous = recent[recent.length - 1];
    if (previous && at - previous.at > CADENCE_SILENCE_MS) recent = [];
    total = Math.max(total, Math.floor(steps));
    recent.push({ at, total });
    while (recent.length > 1 && recent[0].at < at - CADENCE_WINDOW_MS) recent.shift();
    reportedCadence = finite(event.currentCadence) && event.currentCadence >= 0 ? { spm: event.currentCadence * 60, at } : null;
    dataAt = at;
    knownAt = Math.max(knownAt ?? at, at);
    wake();
    callback?.(total, at);
  };

  /**
   * Android: asks the plugin's flush() for the catch-up of the waiters waiting now (see above). Flushed: the total is
   * complete up to the moment it was asked, never later than now; those waiters wake, and the callback gets the total
   * dated there unless an event since told more (callbacks never go back in time). A later waiter waits for its own.
   */
  const flushHeld = (current: number) => {
    if (flushUnsupported) return;
    const asked = waiters.slice();
    Promise.resolve()
      .then(() => plugin.flush?.({ timeoutMs: FLUSH_TIMEOUT_MS }))
      .then(
        (result) => {
          if (result === undefined) {
            flushUnsupported = true;
            return;
          }
          if (current !== generation || result?.flushed !== true || !finite(result.requestedAt)) return;
          const upTo = Math.min(result.requestedAt, now());
          const told = knownAt !== null && knownAt >= upTo;
          if (!told) knownAt = upTo;
          waiters = waiters.filter((resolve) => !asked.includes(resolve));
          for (const resolve of asked) resolve();
          if (!told) callback?.(total, upTo);
        },
        () => {
          flushUnsupported = true;
        },
      );
  };

  /** iOS: the exact count of this start between its beginning and `end` (null: refused, or not a count). */
  const countUntil = (end: number): Promise<number | null> => {
    const current = generation;
    const start = measuredFrom ?? requestedAt;
    if (!(end > start)) return Promise.resolve(null);
    return plugin.getMeasurement({ start, end }).then(
      (measurement) => {
        const steps = measurement?.numberOfSteps;
        return current === generation && finite(steps) && steps >= 0 ? Math.floor(steps) : null;
      },
      () => null,
    );
  };

  const detach = () => {
    const previous = listener;
    listener = null;
    void previous?.then((registered) => registered.remove()).catch(() => undefined);
  };

  return {
    source: "native",

    support(): StepSupport {
      // Before the first answer of isAvailable(): supported, the start asks (requestPermission resolves it)
      return { supported: stepCounting !== false, needsPermission: known !== "granted" };
    },

    available: probe,

    knownPermission: () => known,

    async pedometer() {
      if (!(await probe())) return null;
      return { permission: remember(await readPermission()) };
    },

    async requestPermission(): Promise<MotionPermission> {
      if (!(await probe())) return "unsupported";
      return remember(await ask()) === "granted" ? "granted" : "denied";
    },

    async preparePermission() {
      if (!(await probe())) return null;
      return { permission: remember(await ask()) };
    },

    onStartFailure(next) {
      failure = next;
    },

    start(onSteps) {
      detach();
      const current = ++generation;
      callback = onSteps;
      running = false;
      received = false;
      total = 0;
      dataAt = null;
      knownAt = null;
      measuredFrom = null;
      firstAt = null;
      recent = [];
      reportedCadence = null;
      wake();
      requestedAt = now();
      // Listening before the start: the first event of Android (the origin of the count) is never missed
      listener = plugin.addListener("measurement", (event) => onMeasurement(current, event));
      void listener.catch(() => undefined);
      // A pedometer left running by an earlier page keeps its old origin: stopped first, so it counts from now
      plugin
        .stopMeasurementUpdates()
        .catch(() => undefined)
        .then(() => (current === generation ? plugin.startMeasurementUpdates() : undefined))
        .then(() => {
          if (current !== generation) return;
          running = true;
          measuredFrom ??= requestedAt;
        })
        .catch(() => {
          if (current !== generation) return;
          generation++;
          callback = null;
          // Withdrawn in the settings since it was read: the next start reads it again (no dialog in this page)
          known = null;
          trusted = false;
          detach();
          failure?.();
        });
    },

    stop() {
      generation++;
      callback = null;
      running = false;
      received = false;
      wake();
      detach();
      plugin.stopMeasurementUpdates().catch(() => undefined);
    },

    hasData() {
      return received;
    },

    lastDataAt() {
      return knownAt;
    },

    originAt() {
      if (!running) return null;
      // iOS counts from the start of the measurement, Android from its first event (null until it comes)
      return platform === "ios" ? measuredFrom : firstAt;
    },

    cadenceSpm(at) {
      if (!running || dataAt === null || at - dataAt > CADENCE_SILENCE_MS) return null;
      if (reportedCadence && at - reportedCadence.at <= CADENCE_SILENCE_MS && reportedCadence.spm > 0) {
        return reportedCadence.spm <= MAX_CADENCE_SPM ? reportedCadence.spm : null;
      }
      const first = recent[0];
      const last = recent[recent.length - 1];
      if (!first || !last || last.at - first.at < CADENCE_MIN_SPAN_MS) return null;
      const spm = ((last.total - first.total) / (last.at - first.at)) * 60_000;
      return spm > 0 && spm <= MAX_CADENCE_SPM ? spm : null;
    },

    speedHint() {
      // The pedometer tells steps from strides itself
    },

    catchUp(at, staleSince) {
      // Nothing measured yet: a pedometer that never reports keeps its steps unavailable (no exact count creates them)
      if (!running || !callback || !received) return null;
      const current = generation;
      if (platform === "ios") {
        // The exact count since the start, whatever the updates delivered so far: the total is known up to `at`
        return countUntil(at).then((steps) => {
          if (current !== generation || steps === null) return;
          received = true;
          total = Math.max(total, steps);
          knownAt = Math.max(knownAt ?? at, at);
          callback?.(total, at);
        });
      }
      // Android: fresh unless the page was hidden or came back without a total known since (the steps of the locked
      // screen are owed: they come with the next event, or with the events a flush delivers)
      if (staleSince === null || (knownAt !== null && knownAt > staleSince)) return null;
      return new Promise<void>((resolve) => {
        waiters.push(resolve);
        flushHeld(current);
      });
    },

    catchUpTo(end) {
      // Android keeps no history: the next event (or a flush) tells the current total, never a past one
      if (platform !== "ios" || !running || !callback) return null;
      return countUntil(end);
    },
  };
}

/**
 * The step source of the store app: the pedometer when the phone has one and the runner allowed it, else the motion
 * estimate of the web view (no step sensor, permission refused, or the pedometer failed to start). The choice is made
 * at each start and stays for that run (`source` tells which one counts). Once the pedometer is known to be allowed in
 * this page (asked at "Préparer le GPS", or by an earlier start), no permission is needed: the start stays inside the
 * tap, which unlocks the audio.
 */
export function createAppStepProvider(native: NativeStepProvider, motion: StepProvider | null): StepProvider {
  let counting: StepProvider | null = null;
  let onSteps: ((total: number, at: number) => void) | null = null;

  const nativeAllowed = () => native.support().supported && native.knownPermission() === "granted";
  const current = (): StepProvider | null => counting ?? (nativeAllowed() ? native : motion);

  native.onStartFailure(() => {
    if (counting !== native) return;
    // Nothing was counted yet (hasData() was false): the motion estimate takes over from the same origin
    counting = motion;
    if (motion && onSteps) motion.start(onSteps);
  });

  return {
    get source() {
      return current()?.source ?? "motion";
    },

    support() {
      // Not read yet in this page: requestPermission() reads it (asks once) and prepares the fallback. Refused: the
      // motion estimate, with its own needs (none on Android, the web view's permission on iOS)
      if (native.support().supported && native.knownPermission() !== "denied") return { supported: true, needsPermission: !nativeAllowed() };
      return motion?.support() ?? { supported: false, needsPermission: false };
    },

    requestPermission() {
      // Synchronously, inside the tap: the web view's motion permission (iOS) needs the gesture, and is the fallback
      const fallback: Promise<MotionPermission> =
        motion === null
          ? Promise.resolve("unsupported")
          : motion.support().needsPermission
            ? motion.requestPermission()
            : Promise.resolve(motion.support().supported ? "granted" : "unsupported");
      return native.requestPermission().then((answer) => (answer === "granted" ? "granted" : fallback));
    },

    pedometer: () => native.pedometer(),

    preparePermission: () => native.preparePermission?.() ?? Promise.resolve(null),

    start(next) {
      counting?.stop();
      onSteps = next;
      counting = nativeAllowed() ? native : motion;
      counting?.start(next);
    },

    stop() {
      const active = counting;
      counting = null;
      onSteps = null;
      active?.stop();
    },

    hasData: () => current()?.hasData() ?? false,
    lastDataAt: () => current()?.lastDataAt() ?? null,
    originAt: () => current()?.originAt?.() ?? null,
    cadenceSpm: (at) => current()?.cadenceSpm(at) ?? null,
    speedHint: (speedMps, at) => current()?.speedHint(speedMps, at),
    catchUp: (at, staleSince) => (counting === native ? native.catchUp?.(at, staleSince) ?? null : null),
    catchUpTo: (end) => (counting === native ? native.catchUpTo?.(end) ?? null : null),
  };
}
