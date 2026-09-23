"use client";

import { useI18n } from "locales/client";

import type { RunMode } from "../model/types";

/** Name of a kind of run ("Course libre", "Objectif distance"...). */
export function useModeLabel(): (mode: RunMode) => string {
  const t = useI18n();
  return (mode) => {
    switch (mode) {
      case "distance_goal":
        return t("running.modes.distance_goal");
      case "duration_goal":
        return t("running.modes.duration_goal");
      case "intervals":
        return t("running.modes.intervals");
      case "treadmill":
        return t("running.modes.treadmill");
      default:
        return t("running.modes.free");
    }
  };
}
