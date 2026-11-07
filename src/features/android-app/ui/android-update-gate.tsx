"use client";

import dynamic from "next/dynamic";

import { useIsGalaxyStoreBuild, useNativePlatform } from "@/shared/lib/native/use-native-app";

// Its own chunk, fetched only inside the Android app from saha-fit.com: the website, the iPhone app and the Galaxy Store
// build never download it
const AndroidUpdateBanner = dynamic(() => import("./android-update-banner").then((module) => module.AndroidUpdateBanner), { ssr: false });

/**
 * The update message of the Android app (android-update-banner.tsx), mounted once in the app shell; nothing elsewhere.
 * Never in the Galaxy Store build: its updates come from the store, and the banner's button opens the APK (Samsung
 * rules 1.1.8 and 3.2.2). A fix every member must have then reaches it only with a new Galaxy Store version.
 */
export function AndroidUpdateGate() {
  const android = useNativePlatform() === "android";
  const galaxyStoreBuild = useIsGalaxyStoreBuild();
  return android && !galaxyStoreBuild ? <AndroidUpdateBanner /> : null;
}
