/**
 * The store app seen from the server (no Capacitor, no React): its id and its user agent. The pages of the app are the
 * website's, and capacitor.config.ts appends "SahaFitApp/android" (or ios) to the app's user agent. The Android build
 * for the Galaxy Store adds "SahaFitStore/galaxy" after it (androidStoreFromUserAgent).
 */

export type NativePlatform = "android" | "ios";

/** Package / bundle id of the app (capacitor.config.ts appId). */
export const SAHAFIT_APP_ID = "com.software4u.sahafit";

const APP_USER_AGENT = /\bSahaFitApp\/(android|ios)\b/;

/** The store app that sent this request, from its user agent; null for a browser. */
export function storeAppFromUserAgent(userAgent: string | null | undefined): NativePlatform | null {
  const match = userAgent ? APP_USER_AGENT.exec(userAgent) : null;
  return match ? (match[1] as NativePlatform) : null;
}

/**
 * Where an Android app was installed from: "site" for the APK of saha-fit.com/android (docs/app-android.md), "galaxy" for
 * the build sent to Samsung's Galaxy Store. The two share the package name and the signing key; only the user agent
 * tells them apart.
 */
export type AndroidStore = "site" | "galaxy";

/** The token capacitor.config.ts adds after "SahaFitApp/android" in the Galaxy Store build. */
export const GALAXY_STORE_TOKEN = "SahaFitStore/galaxy";

const GALAXY_STORE = /\bSahaFitStore\/galaxy(?![\w/])/;

/**
 * The Android build that sent this request; null for a browser or the iPhone app. The Galaxy Store build must not show
 * the APK's updates nor its download pages, nor name another store or Samsung (Distribution Guide rules 1.1.8, 1.2.8,
 * 1.3.7, 3.2.2 and 3.2.3; docs/app-android.md, "Galaxy Store"). It pays with Stripe like the website.
 */
export function androidStoreFromUserAgent(userAgent: string | null | undefined): AndroidStore | null {
  if (storeAppFromUserAgent(userAgent) !== "android") return null;
  return GALAXY_STORE.test(userAgent ?? "") ? "galaxy" : "site";
}

/** Whether this request comes from the Galaxy Store build of the Android app. */
export function isGalaxyStoreApp(userAgent: string | null | undefined): boolean {
  return androidStoreFromUserAgent(userAgent) === "galaxy";
}

const IOS_BUILD = /\bSahaFitBuild\/(\d+)\b/;

/**
 * The build number of the iPhone app that sent this request: capacitor.config.ts adds "SahaFitBuild/<n>" to the user
 * agent of the builds made by the ios-release workflow, from 1.0.0 (5) on. Null for a browser, the Android app or an
 * older iPhone build.
 */
export function iosAppBuildFromUserAgent(userAgent: string | null | undefined): number | null {
  if (storeAppFromUserAgent(userAgent) !== "ios") return null;
  const match = IOS_BUILD.exec(userAgent ?? "");
  return match ? Number(match[1]) : null;
}

/**
 * Whether a new feature may show for this request: always on the website and in the Android app, and in the iPhone app
 * only from the build that was sent to Apple's review with it (App Store rule 2.5.19: nothing the reviewed version does
 * not describe; docs/app-ios.md, "Quand envoyer une nouvelle version"). An iPhone build without a number counts as older.
 */
export function iosBuildAtLeast(userAgent: string | null | undefined, build: number): boolean {
  if (storeAppFromUserAgent(userAgent) !== "ios") return true;
  const current = iosAppBuildFromUserAgent(userAgent);
  return current !== null && current >= build;
}

/**
 * The app whose purchases must go through its store, from the request's user agent: "ios" for the iPhone app only.
 * App Store rule 3.1.1: the iPhone app sells its subscriptions and AI credits through the App Store only, so it never
 * reaches Stripe nor shows the website's prices. The Android app is installed from saha-fit.com since the Google Play
 * account was closed, or from the Galaxy Store, which allows another payment system: it pays with Stripe like the
 * website (null, as for a browser). Where the question is only "is this the app?", storeAppFromUserAgent answers.
 */
export function storeBillingPlatformFromUserAgent(userAgent: string | null | undefined): "ios" | null {
  return storeAppFromUserAgent(userAgent) === "ios" ? "ios" : null;
}
