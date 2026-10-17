import { existsSync } from "node:fs";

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
