"use client";

import dynamic from "next/dynamic";

import { useNativePlatform } from "@/shared/lib/native/use-native-app";

// Its own chunk, fetched only inside the Android app: the website and the iPhone app never download it
const AppVersionEntry = dynamic(() => import("./app-version-entry").then((module) => module.AppVersionEntry), { ssr: false });

/** The app's version and the way to its update check (app-version-entry.tsx), inside the Android app only; nothing elsewhere. */
export function AndroidAppVersionEntry() {
  return useNativePlatform() === "android" ? <AppVersionEntry /> : null;
}
