"use client";

import { useI18n } from "locales/client";

import { formatClock, NO_VALUE } from "../model/format";

import type { HiitFormat } from "../model/types";

/**
 * Short duration labels of the setup (steppers, chips): "Aucun" for 0, "45 s" under a minute, "2 min" for whole
 * minutes, "1:30" otherwise. Digits stay Latin in every locale (the app convention); "—" for anything not showable.
 */
export function useSecondsLabel(): (seconds: number) => string {
  const t = useI18n();
  return (seconds) => {
    if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return NO_VALUE;
    const whole = Math.round(seconds);
    if (whole === 0) return t("hiit.timing.none");
    if (whole < 60) return t("hiit.units.seconds", { n: whole });
    if (whole % 60 === 0) return t("hiit.units.minutes", { n: whole / 60 });
    return formatClock(whole * 1000);
  };
}

/** Name of a format ("Tabata", "HIIT"). */
export function useFormatLabel(): (format: HiitFormat) => string {
  const t = useI18n();
  return (format) => (format === "hiit" ? t("hiit.format.hiit") : t("hiit.format.tabata"));
}
