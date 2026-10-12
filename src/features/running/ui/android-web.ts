"use client";

import { useSyncExternalStore } from "react";

import { isNativeApp } from "@/shared/lib/native/native-app";

/**
 * The website (tab or installed PWA) in a browser on Android: Chrome there stops the GPS of a page as soon as the screen
 * goes off or another app comes to the front, which no web code can change. Those runners get the Chrome checklist,
 * the Android wording of the web notice and the link to the SahaFit app for Android (an APK downloaded from the site,
 * whose GPS keeps recording with the screen off). Never in the store apps: the Android app does not need it, and the
 * iPhone app must never mention it (its user agent has no "Android" anyway).
 */
export function isAndroidWeb(userAgent: string, nativeApp: boolean): boolean {
  return !nativeApp && /Android/i.test(userAgent);
}

const subscribe = () => () => undefined;
const readAndroidWeb = () => typeof navigator !== "undefined" && isAndroidWeb(navigator.userAgent, isNativeApp());

/** isAndroidWeb() for a component: false in the server render and the first client render, then the real answer. */
export function useAndroidWeb(): boolean {
  return useSyncExternalStore(subscribe, readAndroidWeb, () => false);
}

/** The web notice of this browser: the Android one speaks of Chrome and of the black screen. */
export function webNoticeKey(androidWeb: boolean) {
  return androidWeb ? ("running.web_notice_android" as const) : ("running.web_notice" as const);
}
