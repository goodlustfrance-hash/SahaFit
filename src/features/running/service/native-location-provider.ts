import { BackgroundGeolocation } from "@capgo/background-geolocation";

import type { BackgroundGeolocationPlugin, CallbackError, Location as NativeLocation } from "@capgo/background-geolocation";
import type { NativePlatform } from "@/shared/lib/native/native-app";
import type { RawFix } from "../model/types";
import type { LocationError, LocationListener, LocationPermission, LocationProvider } from "./location-provider";

import { nativePlatform } from "@/shared/lib/native/native-app";

/**
 * GPS of the store app (@capgo/background-geolocation): positions keep coming with the screen locked or another app
 * in front. On Android a foreground service runs during the run, with a notification (Android requires it); on iOS
 * the app uses the "location" background mode. The run itself is still recorded by the page (run tracker), which the
 * plugin keeps receiving positions in the background. No ACCESS_BACKGROUND_LOCATION: a run is started on screen.
 *
 * iOS asks for "While Using the App" only, never "Always". The plugin's start() would ask for Always whenever a
 * background message is given, and again at each later run while the answer is "While Using" ("Change to Always
 * Allow?"). So the permission is asked first with requestPermissions(["location"]) (requestWhenInUseAuthorization),
 * and start() is told not to ask. While Using is enough: the run starts on screen, and the "location" background mode
 * with allowsBackgroundLocationUpdates (set by the background message) keeps it recording with the screen locked.
 *
 * The plugin's location service belongs to the app, not to the page: it survives a reload of the web view (language
 * selector, iOS reloading the page after a web content crash), while the new page knows nothing of it. stopLeftover()
 * stops it when the page has no watch of its own (run-tracker.ts calls it at startup).
 */

export type NativeGeolocation = Pick<BackgroundGeolocationPlugin, "start" | "stop" | "checkPermissions" | "requestPermissions">;

interface NotificationTexts {
  title: string;
  message: string;
}

/** The notification Android shows during a run, in the page's language. */
const NOTIFICATION_TEXTS: Record<string, NotificationTexts> = {
  fr: { title: "SahaFit · course en cours", message: "Ta position est enregistrée pendant la course." },
  en: { title: "SahaFit · run in progress", message: "Your position is recorded during the run." },
  es: { title: "SahaFit · carrera en curso", message: "Tu posición se registra durante la carrera." },
  pt: { title: "SahaFit · corrida em curso", message: "A sua posição é registada durante a corrida." },
  ru: { title: "SahaFit · пробежка идёт", message: "Твоё местоположение записывается во время пробежки." },
  "zh-CN": { title: "SahaFit · 跑步进行中", message: "跑步期间正在记录你的位置。" },
  ar: { title: "SahaFit · الجري قيد التسجيل", message: "يُسجَّل موقعك أثناء الجري." },
};

function pageTexts(): NotificationTexts {
  const lang = typeof document === "undefined" ? "fr" : document.documentElement.lang;
  return Object.prototype.hasOwnProperty.call(NOTIFICATION_TEXTS, lang) ? NOTIFICATION_TEXTS[lang] : NOTIFICATION_TEXTS.fr;
}

const nullable = (value: number | null | undefined): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

export function toRawFix(location: NativeLocation, receivedAt: number): RawFix {
  return {
    timestamp: nullable(location.time) ?? receivedAt,
    receivedAt,
    lat: location.latitude,
    lon: location.longitude,
    accuracy: nullable(location.accuracy),
    altitude: nullable(location.altitude),
    altitudeAccuracy: nullable(location.altitudeAccuracy),
    speed: nullable(location.speed),
    heading: nullable(location.bearing),
  };
}

/** The plugin rejects with NOT_AUTHORIZED both for a refused permission and for location turned off in the settings. */
function errorOf(error: CallbackError): LocationError["code"] {
  if (error.code === "NOT_AUTHORIZED") return /disabled/i.test(error.message ?? "") ? "unavailable" : "denied";
  return "unavailable";
}

export function createNativeLocationProvider(
  plugin: NativeGeolocation = BackgroundGeolocation,
  options: { now?: () => number; texts?: () => NotificationTexts; platform?: () => NativePlatform | null } = {},
): LocationProvider {
  const now = options.now ?? Date.now;
  const texts = options.texts ?? pageTexts;
  const platform = options.platform ?? nativePlatform;
  let listener: LocationListener | null = null;
  let active = false;
  /** Each start has its own number: what a stopped watch still delivers is ignored. */
  let generation = 0;
  /** stop() of a service left by an earlier page, still running: the next start waits for it. */
  let leftoverStop: Promise<void> | null = null;

  const watch = (current: number, retried: boolean) => {
    // Never a start before the stop of an earlier page's service has gone through
    if (leftoverStop) {
      void leftoverStop.then(() => {
        if (current === generation) watch(current, retried);
      });
      return;
    }
    if (platform() === "ios") {
      // While Using only (see above): asked here, and start() asks for nothing
      void plugin
        .requestPermissions({ permissions: ["location"] })
        .catch(() => undefined)
        .then(() => {
          if (current === generation) start(current, retried, false);
        });
      return;
    }
    // Android asks in start(), for the foreground location only
    start(current, retried, true);
  };

  const start = (current: number, retried: boolean, requestPermissions: boolean) => {
    const { title, message } = texts();
    plugin
      .start({ backgroundTitle: title, backgroundMessage: message, requestPermissions, stale: false, distanceFilter: 0 }, (location, error) => {
        if (current !== generation) return;
        if (error) {
          // The service of an earlier page (reloaded during a run) is still running: it is replaced by this one
          if (error.code === "ALREADY_STARTED" && !retried) {
            plugin
              .stop()
              .catch(() => undefined)
              .then(() => {
                if (current === generation) watch(current, true);
              });
            return;
          }
          active = false;
          listener?.onError({ code: errorOf(error) });
          return;
        }
        if (location) listener?.onFix(toRawFix(location, now()));
      })
      .catch(() => {
        if (current !== generation) return;
        active = false;
        listener?.onError({ code: "unavailable" });
      });
  };

  return {
    kind: "native",

    support() {
      return { supported: true, reason: null };
    },

    async permission(): Promise<LocationPermission> {
      try {
        const state = (await plugin.checkPermissions()).location;
        if (state === "granted" || state === "denied") return state;
        return state ? "prompt" : "unknown";
      } catch {
        return "unknown";
      }
    },

    start(nextListener) {
      listener = nextListener;
      if (active) return;
      active = true;
      watch(++generation, false);
    },

    stop() {
      generation++;
      listener = null;
      if (!active) return;
      active = false;
      plugin.stop().catch(() => undefined);
    },

    isActive() {
      return active;
    },

    stopLeftover() {
      // This page's own watch is stopped by stop(), never here
      if (active) return;
      const stopping = plugin.stop().catch(() => undefined);
      leftoverStop = stopping;
      void stopping.then(() => {
        if (leftoverStop === stopping) leftoverStop = null;
      });
    },
  };
}
