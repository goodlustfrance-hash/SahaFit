import { describe, expect, it } from "vitest";

import { createNativeLocationProvider, toRawFix } from "./native-location-provider";

import type { CallbackError, Location } from "@capgo/background-geolocation";
import type { RawFix } from "../model/types";
import type { NativeGeolocation } from "./native-location-provider";
import type { LocationError } from "./location-provider";

type Callback = (position?: Location, error?: CallbackError) => void;

function fakePlugin(location: "granted" | "denied" | "prompt" = "granted") {
  const calls: Array<{ options: Record<string, unknown>; callback: Callback }> = [];
  /** Every call to the plugin, in order. */
  const log: string[] = [];
  const requests: unknown[] = [];
  let stops = 0;
  const plugin: NativeGeolocation = {
    start: async (options, callback) => {
      log.push("start");
      calls.push({ options: options as Record<string, unknown>, callback });
    },
    stop: async () => {
      log.push("stop");
      stops++;
    },
    checkPermissions: async () => ({ location }),
    requestPermissions: async (options) => {
      log.push("requestPermissions");
      requests.push(options);
      return { location, backgroundLocation: location === "granted" ? "when_in_use" : location };
    },
  };
  return { plugin, calls, log, requests, stops: () => stops };
}

const point = (overrides: Partial<Location> = {}): Location => ({
  latitude: 48.8566,
  longitude: 2.3522,
  accuracy: 4,
  altitude: 35,
  altitudeAccuracy: 3,
  simulated: false,
  bearing: 90,
  speed: 3.1,
  time: 1_000,
  ...overrides,
});

const error = (code: string, message: string) => Object.assign(new Error(message), { code }) as CallbackError;

function collect() {
  const fixes: RawFix[] = [];
  const errors: LocationError[] = [];
  return { fixes, errors, listener: { onFix: (fix: RawFix) => fixes.push(fix), onError: (e: LocationError) => errors.push(e) } };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("native GPS of the app", () => {
  it("starts one watch with the notification in the page's language, fresh positions only, every metre", () => {
    const fake = fakePlugin();
    const provider = createNativeLocationProvider(fake.plugin, { texts: () => ({ title: "T", message: "M" }) });
    const sink = collect();
    provider.start(sink.listener);
    provider.start(sink.listener);
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0].options).toEqual({ backgroundTitle: "T", backgroundMessage: "M", requestPermissions: true, stale: false, distanceFilter: 0 });
    expect(provider.isActive()).toBe(true);
    expect(provider.kind).toBe("native");
  });

  it("turns the plugin's positions into raw fixes (missing values stay null, time falls back to reception)", () => {
    expect(toRawFix(point(), 2_000)).toEqual({
      timestamp: 1_000,
      receivedAt: 2_000,
      lat: 48.8566,
      lon: 2.3522,
      accuracy: 4,
      altitude: 35,
      altitudeAccuracy: 3,
      speed: 3.1,
      heading: 90,
    });
    expect(toRawFix(point({ time: null, altitude: null, bearing: null, speed: null }), 2_000)).toMatchObject({
      timestamp: 2_000,
      altitude: null,
      heading: null,
      speed: null,
    });
  });

  it("delivers positions to the current listener until stopped, never after", () => {
    const fake = fakePlugin();
    const provider = createNativeLocationProvider(fake.plugin, { now: () => 5_000 });
    const sink = collect();
    provider.start(sink.listener);
    fake.calls[0].callback(point());
    provider.stop();
    fake.calls[0].callback(point({ time: 2_000 }));
    expect(sink.fixes.map((fix) => fix.timestamp)).toEqual([1_000]);
    expect(fake.stops()).toBe(1);
    expect(provider.isActive()).toBe(false);
  });

  it("reports a refused permission and location turned off, and can start again afterwards", () => {
    const fake = fakePlugin();
    const provider = createNativeLocationProvider(fake.plugin);
    const sink = collect();
    provider.start(sink.listener);
    fake.calls[0].callback(undefined, error("NOT_AUTHORIZED", "User denied location permission"));
    expect(provider.isActive()).toBe(false);
    provider.start(sink.listener);
    fake.calls[1].callback(undefined, error("NOT_AUTHORIZED", "Location services disabled."));
    expect(sink.errors).toEqual([{ code: "denied" }, { code: "unavailable" }]);
  });

  it("replaces the service left running by an earlier page (reload during a run), once", async () => {
    const fake = fakePlugin();
    const provider = createNativeLocationProvider(fake.plugin);
    const sink = collect();
    provider.start(sink.listener);
    fake.calls[0].callback(undefined, error("ALREADY_STARTED", "Service already started"));
    await flush();
    expect(fake.stops()).toBe(1);
    expect(fake.calls).toHaveLength(2);
    fake.calls[1].callback(undefined, error("ALREADY_STARTED", "Service already started"));
    await flush();
    expect(fake.calls).toHaveLength(2);
    expect(sink.errors).toEqual([{ code: "unavailable" }]);
  });

  it("asks iOS for While Using only, then starts without letting the plugin ask for Always", async () => {
    const fake = fakePlugin();
    const provider = createNativeLocationProvider(fake.plugin, { platform: () => "ios", texts: () => ({ title: "T", message: "M" }) });
    provider.start(collect().listener);
    await flush();
    expect(fake.requests).toEqual([{ permissions: ["location"] }]);
    expect(fake.log).toEqual(["requestPermissions", "start"]);
    // The background message keeps the updates going with the screen locked; requestPermissions false: no Always
    expect(fake.calls[0].options).toMatchObject({ backgroundMessage: "M", requestPermissions: false });
  });

  it("starts even when the iOS permission request fails, and never asks for the background location", async () => {
    const fake = fakePlugin();
    fake.plugin.requestPermissions = async () => {
      throw Object.assign(new Error("A permission request is already in progress"), { code: "PERMISSION_REQUEST_IN_PROGRESS" });
    };
    const provider = createNativeLocationProvider(fake.plugin, { platform: () => "ios" });
    provider.start(collect().listener);
    await flush();
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0].options.requestPermissions).toBe(false);
  });

  it("lets Android ask in start(), at once", () => {
    const fake = fakePlugin();
    const provider = createNativeLocationProvider(fake.plugin, { platform: () => "android" });
    provider.start(collect().listener);
    expect(fake.requests).toEqual([]);
    expect(fake.calls[0].options.requestPermissions).toBe(true);
  });

  it("stops the service an earlier page left running, before its own start", async () => {
    const fake = fakePlugin();
    const provider = createNativeLocationProvider(fake.plugin, { platform: () => "android" });
    provider.stopLeftover?.();
    provider.start(collect().listener);
    // The start waits for the stop to go through
    expect(fake.calls).toHaveLength(0);
    await flush();
    expect(fake.log).toEqual(["stop", "start"]);
    expect(provider.isActive()).toBe(true);
  });

  it("never stops its own watch as a leftover", async () => {
    const fake = fakePlugin();
    const provider = createNativeLocationProvider(fake.plugin, { platform: () => "android" });
    provider.start(collect().listener);
    provider.stopLeftover?.();
    await flush();
    expect(fake.stops()).toBe(0);
    expect(provider.isActive()).toBe(true);
  });

  it("drops a start that waited for a leftover stop when the page stops first", async () => {
    const fake = fakePlugin();
    const provider = createNativeLocationProvider(fake.plugin, { platform: () => "android" });
    provider.stopLeftover?.();
    provider.start(collect().listener);
    provider.stop();
    await flush();
    expect(fake.calls).toHaveLength(0);
    expect(provider.isActive()).toBe(false);
  });

  it("reads the permission without asking", async () => {
    expect(await createNativeLocationProvider(fakePlugin("granted").plugin).permission()).toBe("granted");
    expect(await createNativeLocationProvider(fakePlugin("denied").plugin).permission()).toBe("denied");
    expect(await createNativeLocationProvider(fakePlugin("prompt").plugin).permission()).toBe("prompt");
  });
});
