import { existsSync } from "node:fs";

import type { CapacitorConfig } from "@capacitor/cli";

/**
 * SahaFit in the stores (Capacitor). The app opens the live site (saha-fit.com): the pages, Server Actions and
 * sign-in are the website's, and the native plugins (GPS in the background, push, Google Play purchases, Google
 * sign-in) are reached from those pages through the Capacitor bridge (src/shared/lib/native-app.ts).
 * - `SAHAFIT_APP_URL` (optional) points a development build at another server.
 * - errorPath: public/offline.html, copied into mobile/www by `pnpm mobile:sync`, shown when the very first load fails
 *   (afterwards the service worker answers offline).
 * - The user agent ends with "SahaFitApp/android": the server shows the Google Play offers instead of Stripe. It also
 *   says "SahaFitPush/fcm" when the build has its Firebase config (mobile/android/app/google-services.json): without
 *   it, the push plugin must not be called (it would stop the app).
 * See docs/app-android.md.
 */
/** Read when `cap sync` runs (from the repository root). */
const hasFirebase = existsSync("mobile/android/app/google-services.json");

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
    appendUserAgent: hasFirebase ? "SahaFitApp/android SahaFitPush/fcm" : "SahaFitApp/android",
    // @capgo/background-geolocation: without it, positions stop after 5 minutes in the background
    useLegacyBridge: true,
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
      // Only Google on Android (Sign in with Apple comes with iOS)
      providers: { google: true, facebook: false, apple: false, twitter: false },
      logLevel: 1,
    },
  },
};

export default config;
