import { BackgroundGeolocation } from "@capgo/background-geolocation";

import type { BackgroundGeolocationPlugin, CallbackError, Location as NativeLocation } from "@capgo/background-geolocation";
import type { RawFix } from "../model/types";
import type { LocationError, LocationListener, LocationPermission, LocationProvider } from "./location-provider";

/**
 * GPS of the store app (@capgo/background-geolocation): positions keep coming with the screen locked or another app
 * in front. On Android a foreground service runs during the run, with a notification (Android requires it); on iOS
 * the app uses the "location" background mode. The run itself is still recorded by the page (run tracker), which the
 * plugin keeps receiving positions in the background. No ACCESS_BACKGROUND_LOCATION: a run is started on screen.
 */

export type NativeGeolocation = Pick<BackgroundGeolocationPlugin, "start" | "stop" | "checkPermissions">;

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
  options: { now?: () => number; texts?: () => NotificationTexts } = {},
): LocationProvider {
  const now = options.now ?? Date.now;
  const texts = options.texts ?? pageTexts;
  let listener: LocationListener | null = null;
  let active = false;
  /** Each start has its own number: what a stopped watch still delivers is ignored. */
  let generation = 0;

  const watch = (current: number, retried: boolean) => {
    const { title, message } = texts();
    plugin
      .start({ backgroundTitle: title, backgroundMessage: message, requestPermissions: true, stale: false, distanceFilter: 0 }, (location, error) => {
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
  };
}
