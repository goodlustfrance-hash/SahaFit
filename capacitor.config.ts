import { existsSync } from "node:fs";

import { type AndroidStore, GALAXY_STORE_TOKEN } from "./src/shared/lib/native/store-app";

import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The SahaFit apps (Capacitor): the iPhone app is in the App Store, the Android app is installed from saha-fit.com (an
 * APK, page /android). Both open the live site (saha-fit.com): the pages, Server Actions and sign-in are the website's,
 * and the native plugins (GPS in the background, App Store purchases on iOS, the Chrome tab of the Google sign-in and
 * of Stripe on Android, push on Android only for now) are reached from those pages through the Capacitor bridge
 * (src/shared/lib/native/native-app.ts).
 * - `SAHAFIT_APP_URL` (optional) points a development build at another server.
 * - errorPath: public/offline.html, copied into mobile/www by `pnpm mobile:sync`, shown when the very first load fails
 *   (afterwards the service worker answers offline).
 * - The user agent ends with "SahaFitApp/ios" (or "SahaFitApp/android"): in the iPhone app the server shows the App
 *   Store's offers and nothing that leads to Stripe; the Android app pays with Stripe like the website, in a Chrome tab
 *   (docs/billing.md). On Android it also says "SahaFitPush/fcm" when the build has its Firebase config
 *   (mobile/android/app/google-services.json): without it, the push plugin must not be called (it would stop the app).
 * - `SAHAFIT_ANDROID_STORE=galaxy` (given by the android-release workflow) makes the Galaxy Store build: the same APK,
 *   with "SahaFitStore/galaxy" in its user agent, for which the site shows no APK update and no download page
 *   (androidStoreFromUserAgent in src/shared/lib/native/store-app.ts, docs/app-android.md, "Galaxy Store").
 * See docs/app-android.md, docs/app-ios.md and docs/billing.md.
 */
/** Read when `cap sync` runs (from the repository root). */
const hasFirebase = existsSync("mobile/android/app/google-services.json");
/**
 * The iPhone build number (CURRENT_PROJECT_VERSION), given by the ios-release workflow to its `cap sync ios`: the site
 * reads it in the user agent ("SahaFitBuild/4") to keep a new feature for the build that Apple reviews
 * (src/shared/lib/native/store-app.ts, docs/app-ios.md). Without it (local syncs, the build check), no number.
 */
const iosBuild = /^\d+$/.test(process.env.SAHAFIT_IOS_BUILD ?? "") ? process.env.SAHAFIT_IOS_BUILD : undefined;

/** The Android build to make: the APK of saha-fit.com by default, or the Galaxy Store one. Any other value stops the sync. */
export function androidStoreFromEnv(value: string | undefined): AndroidStore {
  if (value === undefined || value === "" || value === "site") return "site";
  if (value === "galaxy") return "galaxy";
  throw new Error(`SAHAFIT_ANDROID_STORE must be "site" or "galaxy", not "${value}"`);
}

/**
 * The tokens the Android app adds to its user agent. The Galaxy Store build needs its Firebase config: without push, the
 * site would offer it the APK of saha-fit.com to get notifications.
 */
export function androidAppendUserAgent({ store, hasFirebase }: { store: AndroidStore; hasFirebase: boolean }): string {
  if (store === "galaxy" && !hasFirebase) {
    throw new Error("The Galaxy Store build needs mobile/android/app/google-services.json (push)");
  }
  return ["SahaFitApp/android", store === "galaxy" ? GALAXY_STORE_TOKEN : null, hasFirebase ? "SahaFitPush/fcm" : null]
    .filter(Boolean)
    .join(" ");
}

const androidStore = androidStoreFromEnv(process.env.SAHAFIT_ANDROID_STORE);

/**
 * The plugins of package.json minus RevenueCat, which the Android app never calls (it pays with Stripe): without it,
 * the APK carries no Google Play or Amazon billing code (com.android.vending.BILLING), which a store other than Google
 * Play could take for another payment store. A new plugin must be listed here too, or the Android build leaves it out
 * (src/shared/lib/native/capacitor-config.test.ts fails).
 */
const ANDROID_PLUGINS = [
  "@capacitor-community/text-to-speech",
  "@capacitor/app",
  "@capacitor/browser",
  "@capacitor/push-notifications",
  "@capgo/background-geolocation",
  "@capgo/capacitor-pedometer",
  "@capgo/capacitor-social-login",
];

const config: CapacitorConfig = {
  appId: "com.software4u.sahafit",
  appName: "SahaFit",
  webDir: "mobile/www",
  backgroundColor: "#0f0f10",
  server: {
    url: process.env.SAHAFIT_APP_URL ?? "https://saha-fit.com",
    errorPath: "offline.html",
  },
  android: {
    path: "mobile/android",
    appendUserAgent: androidAppendUserAgent({ store: androidStore, hasFirebase }),
    includePlugins: ANDROID_PLUGINS,
    // @capgo/background-geolocation: without it, positions stop after 5 minutes in the background
    useLegacyBridge: true,
  },
  ios: {
    path: "mobile/ios",
    // No "SahaFitPush/fcm": the iOS build has no Firebase Messaging yet, so the site offers no native push (docs/app-ios.md)
    appendUserAgent: iosBuild ? `SahaFitApp/ios SahaFitBuild/${iosBuild}` : "SahaFitApp/ios",
    // The plugins of package.json minus @capacitor/push-notifications: no switched-off push module in the binary
    // (App Store guideline 2.5.19). A new plugin must be listed here too, or the iOS build leaves it out
    // (src/shared/lib/native/capacitor-config.test.ts fails).
    includePlugins: [
      "@capacitor-community/text-to-speech",
      "@capacitor/app",
      "@capacitor/browser",
      "@capgo/background-geolocation",
      "@capgo/capacitor-pedometer",
      "@capgo/capacitor-social-login",
      "@revenuecat/purchases-capacitor",
    ],
    // The page draws under the status bar and the home indicator and keeps clear of them with env(safe-area-inset-*)
    contentInset: "never",
    backgroundColor: "#0f0f10",
    // A long press on a link opens SahaFit's own page, not Safari's preview
    allowsLinkPreview: false,
  },
  plugins: {
    SystemBars: {
      // The site is laid out with viewport-fit=cover and env(safe-area-inset-*)
      insetsHandling: "native",
      initialViewportFitValueHint: "cover",
      // Light icons: the bars show the dark background of the app (styles.xml, MainActivity.java)
      style: "DARK",
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
    SocialLogin: {
      // Sign in with Apple on iOS (src/features/auth/ui/apple-sign-in.ts); Google goes through the browser on both
      providers: { google: true, facebook: false, apple: true, twitter: false },
      logLevel: 1,
    },
  },
};

export default config;
