"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import type { ReactNode } from "react";

import { useNativePlatform } from "@/shared/lib/native/use-native-app";

/**
 * Second guard of the download page (the server already sends the iPhone app home by its user agent): should the iPhone
 * app ever arrive here without it, nothing about the APK stays on screen (Apple guidelines 3.1.1 and 4.x).
 */
export function NotInIosApp({ homeHref, children }: { homeHref: string; children: ReactNode }) {
  const iosApp = useNativePlatform() === "ios";
  const router = useRouter();

  useEffect(() => {
    if (iosApp) router.replace(homeHref);
  }, [iosApp, homeHref, router]);

  return iosApp ? null : children;
}
