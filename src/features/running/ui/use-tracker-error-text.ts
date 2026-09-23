"use client";

import { useCallback } from "react";
import { useI18n } from "locales/client";

import { RunStorageError } from "../storage/run-repository";
import { RunTrackerError } from "../service/run-tracker";

/** Localized message for an error thrown by the tracker (codes of RunTrackerError). Never shows technical details. */
export function useTrackerErrorText(): (error: unknown) => string {
  const t = useI18n();
  return useCallback(
    (error: unknown) => {
      if (error instanceof RunStorageError) return error.code === "quota" ? t("running.errors.quota") : t("running.errors.storage");
      if (!(error instanceof RunTrackerError)) return t("running.errors.unknown");
      switch (error.code) {
        case "run_active":
          return t("running.errors.run_active");
        case "run_active_elsewhere":
          return t("running.errors.run_active_elsewhere");
        case "busy":
          return t("running.errors.busy");
        case "not_prepared":
          return t("running.errors.not_prepared");
        case "invalid_config":
          return t("running.errors.invalid_config");
        case "not_found":
          return t("running.errors.not_found");
        case "already_finished":
          return t("running.errors.already_finished");
        case "not_started":
          return t("running.errors.not_started");
        case "storage":
          return t("running.errors.storage");
        default:
          return t("running.errors.unknown");
      }
    },
    [t],
  );
}
