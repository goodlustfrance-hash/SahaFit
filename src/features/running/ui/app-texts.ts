import type { NativePlatform } from "@/shared/lib/native/native-app";

/**
 * Texts that read differently in the store app. On the website they speak of the browser and of a site's permissions;
 * in the app SahaFit is the app itself, and its permissions are in the phone's settings (App Store guideline 4.2: nothing
 * in the app may read like a web page).
 */
const APP_KEYS = {
  "running.setup.permission_next": "running.app.permission_next",
  "running.permissions.location_explain": "running.app.location_explain",
  "running.settings.keep_screen_on_hint": "running.app.keep_screen_on_hint",
  "running.live.screen_waiting": "running.app.screen_waiting",
  "running.live.screen_denied": "running.app.screen_denied",
  "running.live.screen_unsupported": "running.app.screen_unsupported",
  // The motion estimate of the app's web view stops with the screen (the pedometer, when allowed, does not)
  "running.live.steps_motion": "running.app.steps_motion",
} as const;

export type AppTextKey = keyof typeof APP_KEYS;

/** The website's key, or its store app version when `platform` is set (useNativePlatform). */
export function runningTextKey<K extends AppTextKey>(key: K, platform: NativePlatform | null): K | (typeof APP_KEYS)[K] {
  return platform ? APP_KEYS[key] : key;
}

/** How to allow the location again after a refusal: in the browser on the website, in the phone's settings in the app. */
export function locationDeniedHelpKey(platform: NativePlatform | null) {
  if (platform === "ios") return "running.app.location_denied_help_ios" as const;
  if (platform === "android") return "running.app.location_denied_help_android" as const;
  return "running.permissions.location_denied_help" as const;
}
