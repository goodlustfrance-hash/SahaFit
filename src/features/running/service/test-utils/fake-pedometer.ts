import type { NativePedometer, PedometerFlush, PedometerMeasurement, PedometerPermissionState } from "../native-step-provider";

/** Test double of the pedometer plugin (@capgo/capacitor-pedometer) as the store app's page reaches it. */

/**
 * The pedometer plugin as the page sees it: Capacitor's proxy answers every property, "then" included, so a promise
 * resolved with it never settles (native-push.ts). Every test goes through such a proxy: a provider that resolved a
 * promise with the plugin would hang here.
 */
export function proxyOf(plugin: NativePedometer): NativePedometer {
  return new Proxy(plugin, {
    get: (target, property) =>
      property in target ? target[property as keyof NativePedometer] : () => new Promise<never>(() => undefined),
  });
}

export interface FakePedometerOptions {
  stepCounting?: boolean;
  permission?: PedometerPermissionState;
  /** What the dialog answers. */
  answer?: PedometerPermissionState;
  startFails?: boolean;
  /**
   * Android 7 to 9 (API < 29): ACTIVITY_RECOGNITION does not exist there, checkPermissions() answers "prompt" forever
   * while requestPermissions() answers "granted" at once, without a dialog (the plugin's own code).
   */
  noRuntimePermission?: boolean;
  /**
   * flush() (Android, the app builds whose patch has it): "supported" delivers the steps the sensor holds (hold()),
   * then answers { flushed: true, requestedAt } (the moment of the call); "timeout" answers { flushed: false } (no
   * completion in time); "unsupported" (default: the app builds before it) rejects, as Capacitor's proxy does for a
   * method the native side lacks.
   */
  flush?: "supported" | "unsupported" | "timeout";
}

export function fakePedometer(options: FakePedometerOptions = {}, now: () => number = Date.now) {
  let permission = options.permission ?? "granted";
  let listener: ((event: PedometerMeasurement) => void) | null = null;
  const calls: string[] = [];
  const queries: Array<{ start?: number; end?: number }> = [];
  const flushes: Array<{ timeoutMs?: number }> = [];
  const held: number[] = [];
  const deferred: Array<() => void> = [];
  let startedAt = 0;
  const control = {
    calls,
    queries,
    /** Steps the next getMeasurement() answers (iOS: the exact count of the interval). */
    measured: 0,
    removed: 0,
    /** The options of each flush() call. */
    flushes,
    /** While true, the answers of flush() wait for completeFlush(), oldest first (a completion that comes later). */
    deferFlushes: false,
    /** How far the phone's clock is ahead of the page's (the requestedAt of a flush). */
    nativeClockAheadMs: 0,
    /** Steps the sensor holds (screen off, its events not delivered): the next answered flush() delivers them first. */
    hold(numberOfSteps: number) {
      held.push(numberOfSteps);
    },
    /** Answers the oldest deferred flush() (deferFlushes). */
    completeFlush() {
      deferred.shift()?.();
    },
    emit(numberOfSteps: number, extra: Partial<PedometerMeasurement> = {}) {
      listener?.({ numberOfSteps, startDate: startedAt, endDate: now(), ...extra });
    },
    setPermission(next: PedometerPermissionState) {
      permission = next;
    },
  };
  const plugin: NativePedometer = {
    isAvailable: async () => {
      calls.push("isAvailable");
      return { stepCounting: options.stepCounting ?? true };
    },
    checkPermissions: async () => {
      calls.push("checkPermissions");
      return { activityRecognition: options.noRuntimePermission ? "prompt" : permission };
    },
    requestPermissions: async () => {
      calls.push("requestPermissions");
      if (options.noRuntimePermission) return { activityRecognition: "granted" };
      permission = options.answer ?? "granted";
      return { activityRecognition: permission };
    },
    startMeasurementUpdates: async () => {
      calls.push("startMeasurementUpdates");
      if (options.startFails) throw new Error("Activity recognition permission not granted.");
      startedAt = now();
    },
    stopMeasurementUpdates: async () => {
      calls.push("stopMeasurementUpdates");
    },
    getMeasurement: async (range) => {
      calls.push("getMeasurement");
      queries.push(range ?? {});
      return { numberOfSteps: control.measured, startDate: range?.start, endDate: range?.end };
    },
    flush: async (request): Promise<PedometerFlush> => {
      calls.push("flush");
      flushes.push(request ?? {});
      const mode = options.flush ?? "unsupported";
      if (mode === "unsupported") throw new Error("\"CapacitorPedometer.flush()\" is not implemented on android");
      if (mode === "timeout") return { flushed: false };
      const requestedAt = now() + control.nativeClockAheadMs;
      await new Promise<void>((resolve) => {
        if (control.deferFlushes) deferred.push(resolve);
        else resolve();
      });
      // The events the sensor held reach the page before the answer
      for (const steps of held.splice(0)) control.emit(steps);
      return { flushed: true, requestedAt };
    },
    addListener: async (_event, next) => {
      calls.push("addListener");
      listener = next;
      return {
        remove: async () => {
          control.removed++;
          listener = null;
        },
      };
    },
  };
  return { plugin: proxyOf(plugin), control };
}
