"use client";

import dynamic from "next/dynamic";

import { useNativePlatform } from "@/shared/lib/native/use-native-app";

// Its own chunk, fetched only inside the Android app: the website and the iPhone app never download it
const AndroidUpdateBanner = dynamic(() => import("./android-update-banner").then((module) => module.AndroidUpdateBanner), { ssr: false });

/** The update message of the Android app (android-update-banner.tsx), mounted once in the app shell; nothing elsewhere. */
export function AndroidUpdateGate() {
  return useNativePlatform() === "android" ? <AndroidUpdateBanner /> : null;
}
