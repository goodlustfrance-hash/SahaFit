"use client";

import dynamic from "next/dynamic";

import { useIsGalaxyStoreBuild, useNativePlatform } from "@/shared/lib/native/use-native-app";

// Its own chunk, fetched only inside the Android app: the website and the iPhone app never download it
const AppVersionEntry = dynamic(() => import("./app-version-entry").then((module) => module.AppVersionEntry), { ssr: false });

/**
 * The app's version and the way to its update check (app-version-entry.tsx), inside the Android app only; nothing
 * elsewhere. The Galaxy Store build shows its version alone: it is updated by its store, and saha-fit.com/android sends
 * it home (Samsung rules 1.1.8 and 3.2.2).
 */
export function AndroidAppVersionEntry() {
  const android = useNativePlatform() === "android";
  const galaxyStoreBuild = useIsGalaxyStoreBuild();
  return android ? <AppVersionEntry updateCheck={!galaxyStoreBuild} /> : null;
}
