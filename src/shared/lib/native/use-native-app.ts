"use client";

import { useSyncExternalStore } from "react";

import { isNativeApp, nativePlatform } from "./native-app";

import type { NativePlatform } from "./native-app";

const subscribe = () => () => undefined;

/** isNativeApp() for a component: false in the server render and the first client render, then the real answer. */
export function useIsNativeApp(): boolean {
  return useSyncExternalStore(subscribe, isNativeApp, () => false);
}

/** nativePlatform() for a component: null in the server render and the first client render, then the real answer. */
export function useNativePlatform(): NativePlatform | null {
  return useSyncExternalStore(subscribe, nativePlatform, () => null);
}
