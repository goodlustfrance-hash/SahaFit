import { describe, expect, it, vi } from "vitest";

import { createWebLocationProvider, WATCH_OPTIONS } from "./location-provider";

import type { RawFix } from "../model/types";
import type { LocationError } from "./location-provider";

function fakeGeolocation() {
  let nextId = 1;
  const active = new Map<number, { success: PositionCallback; error: PositionErrorCallback | null | undefined }>();
  const geolocation = {
    watchPosition: vi.fn((success: PositionCallback, error?: PositionErrorCallback | null, _options?: PositionOptions) => {
      const id = nextId++;
      active.set(id, { success, error });
      return id;
    }),
    clearWatch: vi.fn((id: number) => {
      active.delete(id);
    }),
    getCurrentPosition: vi.fn(),
  };
  const only = () => {
    expect(active.size).toBe(1);
    return [...active.values()][0];
  };
  return {
    geolocation: geolocation as unknown as Geolocation,
    mock: geolocation,
    activeCount: () => active.size,
    position(coords: Partial<GeolocationCoordinates>, timestamp: number) {
      const full = { accuracy: 5, altitude: null, altitudeAccuracy: null, heading: null, speed: null, ...coords };
      only().success({ coords: full, timestamp } as GeolocationPosition);
    },
    error(code: 1 | 2 | 3) {
      only().error?.({ code, message: "" } as GeolocationPositionError);
    },
  };
}

function setup(options: { secure?: boolean; withApi?: boolean } = {}) {
  const geo = fakeGeolocation();
  const clock = { now: 1_000_000 };
  const provider = createWebLocationProvider(() => ({
    geolocation: options.withApi === false ? null : geo.geolocation,
    isSecureContext: options.secure ?? true,
    now: () => clock.now,
  }));
  const fixes: RawFix[] = [];
  const errors: LocationError[] = [];
  const listener = { onFix: (fix: RawFix) => fixes.push(fix), onError: (error: LocationError) => errors.push(error) };
  return { geo, clock, provider, fixes, errors, listener };
}

describe("web location provider", () => {
  it("opens ONE watch with the documented options, even when started twice", () => {
    const { geo, provider, listener, fixes } = setup();
    provider.start(listener);
    const second: RawFix[] = [];
    provider.start({ onFix: (fix) => second.push(fix), onError: () => undefined });
    expect(geo.mock.watchPosition).toHaveBeenCalledTimes(1);
    expect(geo.mock.watchPosition.mock.calls[0][2]).toEqual(WATCH_OPTIONS);
    expect(WATCH_OPTIONS).toEqual({ enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 });
    geo.position({ latitude: 48.85, longitude: 2.35 }, 999_000);
    // The latest listener receives the positions
    expect(fixes).toHaveLength(0);
    expect(second).toHaveLength(1);
    expect(provider.isActive()).toBe(true);
    provider.stop();
    expect(geo.activeCount()).toBe(0);
    expect(provider.isActive()).toBe(false);
  });

  it("maps a position without inventing values: missing ones stay null, 0 stays 0", () => {
    const { geo, provider, listener, fixes, clock } = setup();
    provider.start(listener);
    clock.now = 2_000_000;
    geo.position({ latitude: 48.85, longitude: 2.35, accuracy: 7, speed: 0, heading: Number.NaN, altitude: 35 }, 1_999_500);
    expect(fixes[0]).toEqual({
      timestamp: 1_999_500,
      receivedAt: 2_000_000,
      lat: 48.85,
      lon: 2.35,
      accuracy: 7,
      altitude: 35,
      altitudeAccuracy: null,
      speed: 0,
      heading: null,
    });
  });

  it("reports unsupported contexts without watching", () => {
    const insecure = setup({ secure: false });
    expect(insecure.provider.support()).toEqual({ supported: false, reason: "insecure" });
    insecure.provider.start(insecure.listener);
    expect(insecure.geo.mock.watchPosition).not.toHaveBeenCalled();
    expect(insecure.errors).toEqual([{ code: "unavailable" }]);
    expect(setup({ withApi: false }).provider.support()).toEqual({ supported: false, reason: "no_api" });
    expect(setup().provider.support()).toEqual({ supported: true, reason: null });
  });

  it("maps the error codes; a denied permission ends the watch", () => {
    const { geo, provider, listener, errors } = setup();
    provider.start(listener);
    geo.error(2);
    geo.error(3);
    geo.error(1);
    expect(errors).toEqual([{ code: "unavailable" }, { code: "timeout" }, { code: "denied" }]);
    expect(geo.activeCount()).toBe(0);
    expect(provider.isActive()).toBe(false);
  });

  it("restarts the watch after timeouts without any position for 30 s, clearing the old one first", () => {
    const { geo, provider, listener, clock } = setup();
    provider.start(listener);
    clock.now += 15_000;
    geo.error(3);
    expect(geo.mock.watchPosition).toHaveBeenCalledTimes(1);
    clock.now += 15_000;
    geo.error(3);
    expect(geo.mock.clearWatch).toHaveBeenCalledTimes(1);
    expect(geo.mock.watchPosition).toHaveBeenCalledTimes(2);
    expect(geo.activeCount()).toBe(1);
    // A position resets the delay: the next timeout alone does not restart
    geo.position({ latitude: 48.85, longitude: 2.35 }, clock.now);
    clock.now += 20_000;
    geo.error(3);
    expect(geo.mock.watchPosition).toHaveBeenCalledTimes(2);
  });
});
