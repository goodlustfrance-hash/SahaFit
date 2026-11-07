import { isGalaxyStoreApp, storeAppFromUserAgent } from "@/shared/lib/native/store-app";

/**
 * Who opens saha-fit.com/android, from the request's user agent (the page is rendered on the server, so the iPhone app
 * never receives the download in its HTML, Apple guidelines 3.1.1 and 4.x).
 * - android-app: the Android app itself (it shows its installed version and the update check, not the download);
 * - galaxy-app: the Android app installed from the Galaxy Store (sent back to the home page: it is updated by its store
 *   only and never offers the APK, Samsung rules 1.1.8, 1.2.8 and 3.2.2);
 * - ios-app: the iPhone app (sent back to the home page: nothing about the APK);
 * - iphone: Safari on an iPhone or an iPad (pointed to saha-fit.com/iphone: SahaFit in Safari, on the home screen);
 * - android: a browser on an Android phone (the download and its install steps);
 * - desktop: anything else (the download, and a hint to open the page on the phone).
 */
export type DownloadPageVisitor = "android-app" | "galaxy-app" | "ios-app" | "iphone" | "android" | "desktop";

/** The visitors the download pages (/android, /iphone) send home before any of their HTML is rendered. */
export type HomeBoundVisitor = Extract<DownloadPageVisitor, "galaxy-app" | "ios-app">;

export function downloadPageVisitor(userAgent: string | null | undefined): DownloadPageVisitor {
  const app = storeAppFromUserAgent(userAgent);
  if (app === "ios") return "ios-app";
  if (app) return isGalaxyStoreApp(userAgent) ? "galaxy-app" : "android-app";
  if (!userAgent) return "desktop";
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "iphone";
  return /Android/i.test(userAgent) ? "android" : "desktop";
}

/** Whether the download pages send this visitor home (the apps that must not see the APK nor the other store). */
export function isHomeBoundVisitor(visitor: DownloadPageVisitor): visitor is HomeBoundVisitor {
  return visitor === "galaxy-app" || visitor === "ios-app";
}
