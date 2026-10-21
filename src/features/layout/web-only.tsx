"use client";

import type { ReactNode } from "react";

import { useIsNativeApp } from "@/shared/lib/native/use-native-app";

/**
 * Second guard of what belongs to the website only (the footer's links to /android and /iphone): the server already
 * leaves it out for the store apps' user agent; should an app ever arrive without it, it goes once the app is known.
 */
export function WebOnly({ children }: { children: ReactNode }) {
  return useIsNativeApp() ? null : children;
}
