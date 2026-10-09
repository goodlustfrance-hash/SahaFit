import { createNativeLocationProvider } from "./native-location-provider";

import type { RawFix } from "../model/types";

import { isNativeApp } from "@/shared/lib/native/native-app";

/**
 * Source of GPS positions for the run tracker.
 *
 * Web implementation: ONE navigator.geolocation.watchPosition per provider, with
 * { enableHighAccuracy: true, maximumAge: 0, timeout: 15 s }. These options are requests, not guarantees: the browser
 * decides the accuracy and the rate (often 1 Hz, sometimes much less, and nothing at all when the page is hidden or
 * the screen is locked). maximumAge 0 asks for fresh positions; cached ones can still arrive and are rejected by the
 * engine ("stale"). After repeated TIMEOUT errors with no position for 2 × timeout, the watch is restarted
 * (clearWatch first: there are never two watches). A denied permission ends the watch.
 *
 * Native implementation (the store app, native-location-provider.ts): @capgo/background-geolocation, a foreground
 * service with a notification on Android and the "location" background mode on iOS, so positions keep coming with the
 * screen locked. getLocationProvider() picks it inside the app. The interface below is what both provide.
 */

export interface LocationError {
  code: "denied" | "unavailable" | "timeout";
}

export interface LocationListener {
  onFix(fix: RawFix): void;
  onError(error: LocationError): void;
}

export interface LocationSupport {
  supported: boolean;
  /** "insecure": not a secure context (http on a phone); "no_api": no geolocation API. */
  reason: "insecure" | "no_api" | null;
}

export type LocationPermission = "granted" | "prompt" | "denied" | "unknown";

export interface LocationProvider {
  readonly kind: "web" | "native";
  support(): LocationSupport;
  /** Permissions API when available ("unknown" otherwise, e.g. older Safari). Never prompts. */
  permission(): Promise<LocationPermission>;
  /** Starts watching (or replaces the listener of the running watch): idempotent, never two watches. */
  start(listener: LocationListener): void;
  stop(): void;
  isActive(): boolean;
  /**
   * Stops the location updates an earlier page left running, never this page's own watch. Native only: the store app's
   * location service outlives a reload of the web view, a browser's watch ends with its page.
   */
  stopLeftover?(): void;
}

export const WATCH_OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 };
/** Without any position for this long, a TIMEOUT restarts the watch. */
const RESTART_AFTER_MS = 2 * (WATCH_OPTIONS.timeout ?? 15_000);

export interface WebLocationEnvironment {
  geolocation?: Geolocation | null;
  permissions?: Permissions | null;
  isSecureContext?: boolean;
  now?: () => number;
}

const nullable = (value: number | null | undefined): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

function browserEnvironment(): WebLocationEnvironment {
  if (typeof window === "undefined" || typeof navigator === "undefined") return { geolocation: null, isSecureContext: false };
  return {
    geolocation: "geolocation" in navigator ? navigator.geolocation : null,
    permissions: "permissions" in navigator ? navigator.permissions : null,
    isSecureContext: window.isSecureContext,
  };
}

/** `environment` is resolved at call time (never at import), so the module is safe during server rendering. */
export function createWebLocationProvider(environment?: () => WebLocationEnvironment): LocationProvider {
  const env = () => environment?.() ?? browserEnvironment();
  const now = () => env().now?.() ?? Date.now();

  let watchId: number | null = null;
  let watchGeolocation: Geolocation | null = null;
  let listener: LocationListener | null = null;
  let lastProgressAt = 0;

  const clear = () => {
    if (watchId !== null && watchGeolocation) watchGeolocation.clearWatch(watchId);
    watchId = null;
    watchGeolocation = null;
  };

  const watch = (geolocation: Geolocation) => {
    clear();
    lastProgressAt = now();
    watchGeolocation = geolocation;
    watchId = geolocation.watchPosition(onPosition, onPositionError, WATCH_OPTIONS);
  };

  function onPosition(position: GeolocationPosition) {
    const receivedAt = now();
    lastProgressAt = receivedAt;
    const { coords } = position;
    listener?.onFix({
      timestamp: Number.isFinite(position.timestamp) ? position.timestamp : receivedAt,
      receivedAt,
      lat: coords.latitude,
      lon: coords.longitude,
      accuracy: nullable(coords.accuracy),
      altitude: nullable(coords.altitude),
      altitudeAccuracy: nullable(coords.altitudeAccuracy),
      speed: nullable(coords.speed),
      heading: nullable(coords.heading),
    });
  }

  function onPositionError(error: GeolocationPositionError) {
    // 1 PERMISSION_DENIED, 2 POSITION_UNAVAILABLE, 3 TIMEOUT
    if (error.code === 1) {
      clear();
      listener?.onError({ code: "denied" });
      return;
    }
    if (error.code === 3) {
      listener?.onError({ code: "timeout" });
      const geolocation = watchGeolocation;
      // Some browsers stop delivering after timeouts: a fresh watch (the old one cleared first) gets it going again
      if (geolocation && now() - lastProgressAt >= RESTART_AFTER_MS) watch(geolocation);
      return;
    }
    listener?.onError({ code: "unavailable" });
  }

  return {
    kind: "web",

    support() {
      const current = env();
      if (current.isSecureContext === false) return { supported: false, reason: "insecure" };
      if (!current.geolocation) return { supported: false, reason: "no_api" };
      return { supported: true, reason: null };
    },

    async permission() {
      const permissions = env().permissions;
      if (!permissions || typeof permissions.query !== "function") return "unknown";
      try {
        const status = await permissions.query({ name: "geolocation" as PermissionName });
        return status.state === "granted" || status.state === "denied" || status.state === "prompt" ? status.state : "unknown";
      } catch {
        return "unknown";
      }
    },

    start(nextListener) {
      listener = nextListener;
      if (watchId !== null) return;
      const current = env();
      if (current.isSecureContext === false || !current.geolocation) {
        nextListener.onError({ code: "unavailable" });
        return;
      }
      try {
        watch(current.geolocation);
      } catch {
        clear();
        nextListener.onError({ code: "unavailable" });
      }
    },

    stop() {
      clear();
      listener = null;
    },

    isActive() {
      return watchId !== null;
    },
  };
}

let provider: LocationProvider | null = null;

/** One provider per page: the native one inside the store app, the browser's everywhere else. */
export function getLocationProvider(): LocationProvider {
  if (!provider) provider = isNativeApp() ? createNativeLocationProvider() : createWebLocationProvider();
  return provider;
}
