import { storeAppFromUserAgent } from "@/shared/lib/native/store-app";

/**
 * Who opens saha-fit.com/android, from the request's user agent (the page is rendered on the server, so the iPhone app
 * never receives the download in its HTML, Apple guidelines 3.1.1 and 4.x).
 * - android-app: the Android app itself (it shows its installed version and the update check, not the download);
 * - ios-app: the iPhone app (sent back to the home page: nothing about the APK);
 * - iphone: Safari on an iPhone or an iPad (pointed to saha-fit.com/iphone: SahaFit in Safari, on the home screen);
 * - android: a browser on an Android phone (the download and its install steps);
 * - desktop: anything else (the download, and a hint to open the page on the phone).
 */
export type DownloadPageVisitor = "android-app" | "ios-app" | "iphone" | "android" | "desktop";

export function downloadPageVisitor(userAgent: string | null | undefined): DownloadPageVisitor {
  const app = storeAppFromUserAgent(userAgent);
  if (app) return app === "android" ? "android-app" : "ios-app";
  if (!userAgent) return "desktop";
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "iphone";
  return /Android/i.test(userAgent) ? "android" : "desktop";
}
