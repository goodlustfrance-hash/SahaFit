import type { NativePedometer, PedometerMeasurement, PedometerPermissionState } from "../native-step-provider";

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
}

export function fakePedometer(options: FakePedometerOptions = {}, now: () => number = Date.now) {
  let permission = options.permission ?? "granted";
  let listener: ((event: PedometerMeasurement) => void) | null = null;
  const calls: string[] = [];
  const queries: Array<{ start?: number; end?: number }> = [];
  let startedAt = 0;
  const control = {
    calls,
    queries,
    /** Steps the next getMeasurement() answers (iOS: the exact count of the interval). */
    measured: 0,
    removed: 0,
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
