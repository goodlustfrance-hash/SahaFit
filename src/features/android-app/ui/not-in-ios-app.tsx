"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import type { ReactNode } from "react";

import { useIsGalaxyStoreBuild, useNativePlatform } from "@/shared/lib/native/use-native-app";

/**
 * Second guard of the download pages (the server already sends the iPhone app and the Galaxy Store build home by their
 * user agent): should either app ever arrive here without it, nothing about the APK stays on screen (Apple guidelines
 * 3.1.1 and 4.x; Samsung rules 1.1.8, 1.2.8 and 3.2.2: the Galaxy Store build is updated by its store only).
 */
export function NotInIosApp({ homeHref, children }: { homeHref: string; children: ReactNode }) {
  const iosApp = useNativePlatform() === "ios";
  const galaxyStoreBuild = useIsGalaxyStoreBuild();
  const sentHome = iosApp || galaxyStoreBuild;
  const router = useRouter();

  useEffect(() => {
    if (sentHome) router.replace(homeHref);
  }, [sentHome, homeHref, router]);

  return sentHome ? null : children;
}
