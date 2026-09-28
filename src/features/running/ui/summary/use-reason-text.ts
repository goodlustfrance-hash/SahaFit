"use client";

import { useCurrentLocale, useI18n } from "locales/client";

import { formatDuration, formatSpeedKmh } from "../../model/format";
import { DEFAULT_ENGINE_CONFIG } from "../../model/config";
import { formatDecimal, formatRatioPercent } from "./run-numbers";

import type { RunSummary } from "../../model/types";
import type { ProvenanceReason } from "./metric-provenance";

/** Turns a provenance reason code into its short sentence, with the values of this run. */
export function useReasonText(): (reason: ProvenanceReason | null, summary: RunSummary) => string | null {
  const t = useI18n();
  const locale = useCurrentLocale();
  return (reason, summary) => {
    switch (reason) {
      case null:
        return null;
      case "pace_observed":
        return t("running_history.reasons.pace_observed", { time: formatDuration(summary.observedMs) });
      case "moving_gps":
        return t("running_history.reasons.moving_gps", { speed: formatSpeedKmh(DEFAULT_ENGINE_CONFIG.movingSpeedMps, locale) });
      case "calories_model":
        return t("running_history.reasons.calories_model", { weight: formatDecimal(summary.calories.weightKg, locale) });
      case "calories_unobserved":
        // The weight used, so that a surprising figure can be checked against the profile
        return summary.calories.weightKg === null
          ? t("running_history.reasons.calories_unobserved")
          : t("running_history.reasons.calories_unobserved_weight", { weight: formatDecimal(summary.calories.weightKg, locale) });
      case "steps_coverage":
        return t("running_history.reasons.steps_coverage", { percent: formatRatioPercent(summary.steps.coverage, locale) });
      default:
        return t(`running_history.reasons.${reason}`);
    }
  };
}
