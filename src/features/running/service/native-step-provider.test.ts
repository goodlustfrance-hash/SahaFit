import { beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeSteps } from "./test-utils/fake-services";
import { fakePedometer as createFakePedometer } from "./test-utils/fake-pedometer";
import { selectStepProvider } from "./step-provider";
import { androidMajorVersion, createAppStepProvider, createNativeStepProvider, findNativePedometer, PEDOMETER_PLUGIN } from "./native-step-provider";

import type { FakePedometerOptions } from "./test-utils/fake-pedometer";
import type { NativePedometer, NativePedometerHandle } from "./native-step-provider";

const registered = vi.hoisted(() => ({ plugin: null as NativePedometer | null, names: [] as string[] }));

vi.mock("@capacitor/core", () => ({
  Capacitor: { isPluginAvailable: (name: string) => name === "CapacitorPedometer", isNativePlatform: () => false, getPlatform: () => "web" },
  registerPlugin: (name: string) => {
    registered.names.push(name);
    return registered.plugin;
  },
}));

let clock = 0;
const now = () => clock;
/** Every test goes through Capacitor's proxy (test-utils/fake-pedometer.ts): a promise resolved with it would hang. */
const fakePedometer = (options?: FakePedometerOptions) => createFakePedometer(options, now);

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function provider(platform: NativePedometerHandle["platform"], options?: FakePedometerOptions, userAgent: string | null = null) {
  const fake = fakePedometer(options);
  return { ...fake, native: createNativeStepProvider({ platform, plugin: fake.plugin }, { now, userAgent }) };
}

const ANDROID_9 = "Mozilla/5.0 (Linux; Android 9; SM-G960F Build/PPR1.180610.011; wv) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36";
const ANDROID_14 = "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36";

beforeEach(() => {
  clock = Date.UTC(2026, 9, 1, 7, 0, 0);
  registered.plugin = null;
  registered.names = [];
});

describe("findNativePedometer", () => {
  it("is found only inside an app build that has the plugin (the APK 1.1.1 and iOS 1.0.0 keep the motion estimate)", () => {
    const { plugin } = fakePedometer();
    registered.plugin = plugin;
    expect(findNativePedometer({ platform: () => null })).toBeNull();
    expect(findNativePedometer({ platform: () => "android", pluginAvailable: () => false })).toBeNull();
    expect(registered.names).toEqual([]);
    const found = findNativePedometer({ platform: () => "ios" });
    expect(found?.platform).toBe("ios");
    expect(registered.names).toEqual([PEDOMETER_PLUGIN]);
    expect(findNativePedometer({ platform: () => "android", register: () => { throw new Error("no bridge"); } })).toBeNull();
  });

  it("keeps the motion provider itself where there is no pedometer", () => {
    const motion = createFakeSteps();
    expect(selectStepProvider(null, motion)).toBe(motion);
    expect(selectStepProvider(null, null)).toBeNull();
  });
});

describe("native step provider", () => {
  it("asks the permission once, resets a pedometer left running, and counts from its start", async () => {
    const { native, control } = provider("android", { permission: "prompt" });
    await expect(native.requestPermission()).resolves.toBe("granted");
    expect(control.calls.filter((call) => call === "requestPermissions")).toHaveLength(1);
    await expect(native.requestPermission()).resolves.toBe("granted");
    expect(control.calls.filter((call) => call === "requestPermissions")).toHaveLength(1);

    const totals: Array<[number, number]> = [];
    native.start((total, at) => totals.push([total, at]));
    expect(native.hasData()).toBe(false);
    await settle();
    // Listening first, then stop + start: an earlier page's pedometer counts from another origin
    expect(control.calls.slice(-3)).toEqual(["addListener", "stopMeasurementUpdates", "startMeasurementUpdates"]);
    // Started, but no measurement yet: no data (a pedometer that never reports becomes unavailable in the tracker)
    expect(native.hasData()).toBe(false);
    control.emit(0);
    expect(native.hasData()).toBe(true);
    clock += 1_000;
    control.emit(3);
    expect(totals).toEqual([
      [0, clock - 1_000],
      [3, clock],
    ]);
    expect(native.lastDataAt()).toBe(clock);
  });

  it("ignores the events of a measurement started before this start (reload of the page during a run)", async () => {
    const { native, control } = provider("android");
    const totals: number[] = [];
    native.start((total) => totals.push(total));
    control.emit(3_000, { startDate: clock - 600_000 });
    await settle();
    control.emit(3_010, { startDate: clock - 600_000 });
    control.emit(4);
    expect(totals).toEqual([4]);
  });

  it("asks a refusal once per page, and reports it to the setup screen without a new dialog", async () => {
    const { native, control } = provider("android", { permission: "prompt", answer: "denied" });
    await expect(native.pedometer()).resolves.toEqual({ permission: "prompt" });
    await expect(native.preparePermission?.()).resolves.toEqual({ permission: "denied" });
    // Android answers "prompt-with-rationale" after a first refusal: still no second dialog in this page
    control.setPermission("prompt-with-rationale");
    await expect(native.requestPermission()).resolves.toBe("denied");
    await expect(native.pedometer()).resolves.toEqual({ permission: "denied" });
    expect(control.calls.filter((call) => call === "requestPermissions")).toHaveLength(1);
  });

  it("waits for the dialog already open instead of answering for it", async () => {
    const { native, control } = provider("ios", { permission: "prompt" });
    const [prepared, started] = await Promise.all([native.preparePermission?.(), native.requestPermission()]);
    expect(prepared).toEqual({ permission: "granted" });
    expect(started).toBe("granted");
    expect(control.calls.filter((call) => call === "requestPermissions")).toHaveLength(1);
  });

  it("trusts a granted answer for the page: Android 7 to 9's checkPermissions keeps answering \"prompt\"", async () => {
    const { native, control } = provider("android", { noRuntimePermission: true });
    // No version in the user agent: read as Android 10+, the start asks (the plugin answers at once, no dialog)
    await expect(native.pedometer()).resolves.toEqual({ permission: "prompt" });
    await expect(native.requestPermission()).resolves.toBe("granted");
    // Second read: "prompt" again from checkPermissions, never taken for a refusal of this page
    await expect(native.pedometer()).resolves.toEqual({ permission: "granted" });
    await expect(native.requestPermission()).resolves.toBe("granted");
    expect(native.knownPermission()).toBe("granted");
    expect(control.calls.filter((call) => call === "requestPermissions")).toHaveLength(1);
  });

  it("reads Android 7 to 9 as granted from the user agent: nothing to ask, nothing to explain", async () => {
    const legacy = provider("android", { noRuntimePermission: true }, ANDROID_9);
    await expect(legacy.native.pedometer()).resolves.toEqual({ permission: "granted" });
    expect(legacy.native.support()).toEqual({ supported: true, needsPermission: false });
    await expect(legacy.native.requestPermission()).resolves.toBe("granted");
    expect(legacy.control.calls).not.toContain("requestPermissions");
    // Android 10 and later ask as usual, and so does an iPhone whatever its user agent says
    await expect(provider("android", { permission: "prompt" }, ANDROID_14).native.pedometer()).resolves.toEqual({ permission: "prompt" });
    await expect(provider("ios", { permission: "prompt" }, ANDROID_9).native.pedometer()).resolves.toEqual({ permission: "prompt" });
    expect(androidMajorVersion(ANDROID_9)).toBe(9);
    expect(androidMajorVersion("Mozilla/5.0 (Linux; Android 7.0; Moto G (4))")).toBe(7);
    expect(androidMajorVersion("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)")).toBeNull();
    expect(androidMajorVersion(null)).toBeNull();
  });

  it("drops the trust when the system says \"denied\" (withdrawn in the settings)", async () => {
    const { native, control } = provider("android", { permission: "prompt" });
    await expect(native.requestPermission()).resolves.toBe("granted");
    control.setPermission("denied");
    await expect(native.pedometer()).resolves.toEqual({ permission: "denied" });
    // Back to "prompt" (Android may reset it): refused in this page, no second dialog
    control.setPermission("prompt");
    await expect(native.pedometer()).resolves.toEqual({ permission: "denied" });
    expect(control.calls.filter((call) => call === "requestPermissions")).toHaveLength(1);
  });

  it("has no pedometer without a step sensor", async () => {
    const { native, control } = provider("android", { stepCounting: false });
    await expect(native.requestPermission()).resolves.toBe("unsupported");
    await expect(native.pedometer()).resolves.toBeNull();
    expect(native.support().supported).toBe(false);
    expect(control.calls).not.toContain("requestPermissions");
  });

  it("Android: waits for the first event after the return before a last sample, and only then", async () => {
    const { native, control } = provider("android");
    const totals: number[] = [];
    native.start((total) => totals.push(total));
    await settle();
    control.emit(0);
    clock += 1_000;
    control.emit(30);
    // Never hidden, or an event after the hide or the return: nothing to wait for
    expect(native.catchUp?.(clock, null)).toBeNull();
    expect(native.catchUp?.(clock, clock - 1)).toBeNull();
    // An event of the same instant is not after it
    expect(native.catchUp?.(clock, clock)).not.toBeNull();
    clock += 60_000;
    const returnedAt = clock;
    let caughtUp = false;
    void native.catchUp?.(clock, returnedAt)?.then(() => {
      caughtUp = true;
    });
    await settle();
    expect(caughtUp).toBe(false);
    clock += 300;
    // The steps of the locked screen, all at once
    control.emit(210);
    await settle();
    expect(caughtUp).toBe(true);
    expect(totals.at(-1)).toBe(210);
    expect(control.calls).not.toContain("getMeasurement");
  });

  it("iOS: asks the exact count since the start of the measurement before a last sample", async () => {
    const { native, control } = provider("ios");
    const totals: number[] = [];
    native.start((total) => totals.push(total));
    await settle();
    const startedAt = clock;
    clock += 5_000;
    control.emit(10);
    clock += 3_000;
    control.measured = 16;
    await native.catchUp?.(clock, null);
    expect(control.queries).toEqual([{ start: startedAt, end: clock }]);
    expect(totals).toEqual([10, 16]);
    // The total is known up to the end of the count
    expect(native.lastDataAt()).toBe(clock);
    // Never backwards, but confirmed up to the new end
    clock += 1_000;
    control.measured = 12;
    await native.catchUp?.(clock, null);
    expect(totals).toEqual([10, 16, 16]);
    expect(native.lastDataAt()).toBe(clock);
  });

  it("gives a cadence from the recent events (iOS: its own), none after a silence or from the jump of an unlock", async () => {
    const android = provider("android");
    android.native.start(() => undefined);
    await settle();
    for (let second = 0; second <= 6; second++) {
      android.control.emit(second * 3);
      if (second < 6) clock += 1_000;
    }
    expect(android.native.cadenceSpm(clock)).toBeCloseTo(180, 9);
    // Locked 2 min, then the jump and one more second: no 1 000 steps/min
    clock += 120_000;
    android.control.emit(400);
    expect(android.native.cadenceSpm(clock)).toBeNull();
    clock += 6_000;
    expect(android.native.cadenceSpm(clock)).toBeNull();

    const ios = provider("ios");
    ios.native.start(() => undefined);
    await settle();
    ios.control.emit(5, { currentCadence: 2.5 });
    expect(ios.native.cadenceSpm(clock)).toBe(150);
  });

  it("keeps no data while the pedometer never reports: no exact count turns it into a measured one (iOS)", async () => {
    const android = provider("android");
    android.native.start(() => undefined);
    await settle();
    expect(android.control.calls).toContain("startMeasurementUpdates");
    clock += 60_000;
    expect(android.native.hasData()).toBe(false);
    expect(android.native.lastDataAt()).toBeNull();
    // Never hidden, or hidden: nothing measured, nothing to wait for
    expect(android.native.catchUp?.(clock, null)).toBeNull();
    expect(android.native.catchUp?.(clock, clock - 1_000)).toBeNull();

    const ios = provider("ios");
    const totals: number[] = [];
    ios.native.start((total) => totals.push(total));
    await settle();
    clock += 8_000;
    ios.control.measured = 11;
    // Started, never reported (the motion data of the phone off): nothing is asked, the steps stay unavailable
    expect(ios.native.catchUp?.(clock, null)).toBeNull();
    expect(ios.control.calls).not.toContain("getMeasurement");
    expect(totals).toEqual([]);
    expect(ios.native.hasData()).toBe(false);
    expect(ios.native.lastDataAt()).toBeNull();
    // From its first update on, the exact count is asked
    ios.control.emit(9);
    await ios.native.catchUp?.(clock, null);
    expect(totals).toEqual([9, 11]);
    expect(ios.native.lastDataAt()).toBe(clock);
  });

  it("tells the origin of its count: iOS the start of the measurement, Android its first event", async () => {
    const ios = provider("ios");
    ios.native.start(() => undefined);
    expect(ios.native.originAt?.()).toBeNull();
    await settle();
    const startedAt = clock;
    expect(ios.native.originAt?.()).toBe(startedAt);
    // Locked before the first update: it comes later with every step since the start, the origin stays
    clock += 300_000;
    ios.control.emit(900);
    expect(ios.native.originAt?.()).toBe(startedAt);

    const android = provider("android");
    android.native.start(() => undefined);
    await settle();
    clock += 4_000;
    expect(android.native.originAt?.()).toBeNull();
    android.control.emit(0);
    const firstAt = clock;
    clock += 1_000;
    android.control.emit(3);
    expect(android.native.originAt?.()).toBe(firstAt);
    android.native.stop();
    expect(android.native.originAt?.()).toBeNull();

    // The app's provider before the pedometer is allowed: the motion estimate's, which has none
    const app = createAppStepProvider(provider("ios").native, createFakeSteps());
    expect(app.originAt?.()).toBeNull();
  });

  it("iOS: tells the exact total of a past moment without touching the current one; Android keeps no history", async () => {
    const ios = provider("ios");
    const totals: number[] = [];
    ios.native.start((total) => totals.push(total));
    await settle();
    const startedAt = clock;
    clock += 5_000;
    ios.control.emit(12);
    const eventAt = clock;
    clock += 20_000;
    ios.control.measured = 40;
    await expect(ios.native.catchUpTo?.(clock - 6_000)).resolves.toBe(40);
    expect(ios.control.queries.at(-1)).toEqual({ start: startedAt, end: clock - 6_000 });
    // The current total and its freshness stay those of the last event
    expect(totals).toEqual([12]);
    expect(ios.native.lastDataAt()).toBe(eventAt);
    // Before the start of this measurement: nothing to ask
    await expect(ios.native.catchUpTo?.(startedAt - 1)).resolves.toBeNull();

    const android = provider("android");
    android.native.start(() => undefined);
    await settle();
    android.control.emit(0);
    expect(android.native.catchUpTo?.(clock)).toBeNull();
    expect(android.control.calls).not.toContain("getMeasurement");

    // The app's provider asks the pedometer only while it counts with it
    const app = createAppStepProvider(provider("ios").native, createFakeSteps());
    expect(app.catchUpTo?.(clock)).toBeNull();
  });

  it("stops the updates and the listener: a late event is ignored", async () => {
    const { native, control } = provider("android");
    const totals: number[] = [];
    native.start((total) => totals.push(total));
    await settle();
    native.stop();
    await settle();
    control.emit(12);
    expect(totals).toEqual([]);
    expect(control.removed).toBe(1);
    expect(control.calls.at(-1)).toBe("stopMeasurementUpdates");
    expect(native.hasData()).toBe(false);
  });
});

describe("store app step provider", () => {
  it("counts with the pedometer once it is allowed (source native), never asking it again at each start", async () => {
    const { native, control } = provider("android", { permission: "prompt" });
    const motion = createFakeSteps();
    const app = createAppStepProvider(native, motion);
    expect(app.support()).toEqual({ supported: true, needsPermission: true });
    await expect(app.requestPermission()).resolves.toBe("granted");
    // Known to be allowed: the next starts need nothing (they stay inside the tap, which unlocks the audio)
    expect(app.support()).toEqual({ supported: true, needsPermission: false });
    app.start(() => undefined);
    await settle();
    expect(app.source).toBe("native");
    expect(app.hasData()).toBe(false);
    control.emit(0);
    expect(app.hasData()).toBe(true);
    expect(motion.running).toBe(false);
    app.stop();
    await expect(app.requestPermission()).resolves.toBe("granted");
    expect(control.calls.filter((call) => call === "requestPermissions")).toHaveLength(1);
  });

  it("falls back to the motion estimate when the pedometer is refused", async () => {
    const { native } = provider("ios", { permission: "denied" });
    const motion = createFakeSteps({ needsPermission: true });
    const request = vi.spyOn(motion, "requestPermission");
    const app = createAppStepProvider(native, motion);
    expect(app.support()).toEqual({ supported: true, needsPermission: true });
    await expect(app.requestPermission()).resolves.toBe("granted");
    // Asked inside the tap, before the pedometer's answer: the web view's motion permission needs the gesture
    expect(request).toHaveBeenCalledTimes(1);
    // Refused: the motion estimate's own needs from now on
    expect(app.support()).toEqual(motion.support());
    const totals: number[] = [];
    app.start((total) => totals.push(total));
    expect(app.source).toBe("motion");
    expect(motion.running).toBe(true);
    motion.step(2, clock);
    expect(totals).toEqual([2]);
    expect(app.catchUp?.(clock, null)).toBeNull();
  });

  it("uses the motion estimate on a phone without step sensor, as before", async () => {
    const { native } = provider("android", { stepCounting: false });
    const motion = createFakeSteps();
    const app = createAppStepProvider(native, motion);
    await expect(app.requestPermission()).resolves.toBe("granted");
    expect(app.support()).toEqual(motion.support());
    app.start(() => undefined);
    expect(app.source).toBe("motion");
  });

  it("hands over to the motion estimate when the pedometer fails to start (permission withdrawn)", async () => {
    const { native } = provider("android", { startFails: true });
    const motion = createFakeSteps();
    const app = createAppStepProvider(native, motion);
    await expect(app.requestPermission()).resolves.toBe("granted");
    app.start(() => undefined);
    expect(app.source).toBe("native");
    await settle();
    expect(app.source).toBe("motion");
    expect(motion.running).toBe(true);
    // The next start reads the permission again
    expect(app.support().needsPermission).toBe(true);
  });

  it("Android 7 to 9: the second start after a granted answer still counts with the pedometer", async () => {
    const { native, control } = provider("android", { noRuntimePermission: true });
    const motion = createFakeSteps();
    const app = createAppStepProvider(native, motion);
    expect(app.support().needsPermission).toBe(true);
    await expect(app.requestPermission()).resolves.toBe("granted");
    app.start(() => undefined);
    expect(app.source).toBe("native");
    app.stop();
    // The setup screen reads it again (checkPermissions: "prompt"), then the next start
    await expect(app.pedometer?.()).resolves.toEqual({ permission: "granted" });
    expect(app.support()).toEqual({ supported: true, needsPermission: false });
    app.start(() => undefined);
    expect(app.source).toBe("native");
    expect(motion.running).toBe(false);
    expect(control.calls.filter((call) => call === "requestPermissions")).toHaveLength(1);
  });

  it("uses the pedometer allowed at \"Préparer le GPS\" without asking anything at the start", async () => {
    const { native, control } = provider("android", { permission: "prompt" });
    const app = createAppStepProvider(native, createFakeSteps());
    await expect(app.preparePermission?.()).resolves.toEqual({ permission: "granted" });
    expect(app.support().needsPermission).toBe(false);
    app.start(() => undefined);
    expect(app.source).toBe("native");
    expect(control.calls.filter((call) => call === "requestPermissions")).toHaveLength(1);
  });

  it("reports the pedometer to the setup screen through the page's provider", async () => {
    const { plugin } = fakePedometer({ permission: "prompt" });
    const app = selectStepProvider({ platform: "android", plugin }, createFakeSteps());
    await expect(app?.pedometer?.()).resolves.toEqual({ permission: "prompt" });
  });
});
