"use client";

import { useCallback, useSyncExternalStore } from "react";

import type { WeightUnit } from "@/shared/lib/weight-conversion";

/** Same preference as the volume of a session in progress (workout-session-header.tsx). */
const STORAGE_KEY = "volumeUnit";

const listeners = new Set<() => void>();
/** Choice kept for this page when the browser refuses the write (private mode, blocked storage). */
let pageChoice: WeightUnit | null = null;

/** The stored preference: "lbs", else kg (the unit the builder shows by default). */
export function parseWeightUnit(value: string | null | undefined): WeightUnit {
  return value === "lbs" ? "lbs" : "kg";
}

function readUnit(): WeightUnit {
  if (pageChoice) return pageChoice;
  try {
    return parseWeightUnit(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return "kg";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab changed it
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** kg or lbs for the weights of the statistics; every component using it follows a change at once. */
export function useWeightUnit(): [WeightUnit, (unit: WeightUnit) => void] {
  const unit = useSyncExternalStore(subscribe, readUnit, () => "kg" as const);
  const setUnit = useCallback((next: WeightUnit) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      pageChoice = null;
    } catch {
      pageChoice = next;
    }
    listeners.forEach((listener) => listener());
  }, []);
  return [unit, setUnit];
}
