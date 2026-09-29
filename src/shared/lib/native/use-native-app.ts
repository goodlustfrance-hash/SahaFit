"use client";

import { useSyncExternalStore } from "react";

import { isNativeApp } from "./native-app";

const subscribe = () => () => undefined;

/** isNativeApp() for a component: false in the server render and the first client render, then the real answer. */
export function useIsNativeApp(): boolean {
  return useSyncExternalStore(subscribe, isNativeApp, () => false);
}
