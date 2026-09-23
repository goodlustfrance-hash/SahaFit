"use client";

import { useId, useState } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { formatDistance } from "../../model/format";
import { formatDecimal, parseKilometres } from "./run-numbers";

import type { FormEvent } from "react";

/** Accepted treadmill distances (km). Above 100 km in one treadmill session is a typing error, not a run. */
export const MANUAL_DISTANCE_MIN_KM = 0.01;
export const MANUAL_DISTANCE_MAX_KM = 100;

/** The stored distance in km, typed the way parseKilometres reads it back (comma or dot, no grouping). */
function initialText(currentM: number | null, locale: string): string {
  if (currentM === null || !Number.isFinite(currentM) || currentM <= 0) return "";
  const plain = (currentM / 1000).toFixed(3).replace(/\.?0+$/, "");
  return formatDecimal(1.5, locale, 1).includes(",") ? plain.replace(".", ",") : plain;
}

interface RunManualDistanceProps {
  /** Distance entered before (metres), null when none. */
  currentM: number | null;
  onSave(meters: number): Promise<void>;
}

/** Distance of a treadmill run, typed from the machine's display. Pace and calories are recomputed from it. */
export function RunManualDistance({ currentM, onSave }: RunManualDistanceProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const id = useId();
  const [text, setText] = useState(() => initialText(currentM, locale));
  const [state, setState] = useState<"idle" | "invalid" | "saving" | "saved" | "error">("idle");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const km = parseKilometres(text);
    if (km === null || km < MANUAL_DISTANCE_MIN_KM || km > MANUAL_DISTANCE_MAX_KM) {
      setState("invalid");
      return;
    }
    setState("saving");
    try {
      await onSave(km * 1000);
      setState("saved");
    } catch {
      setState("error");
    }
  };

  return (
    <form className="rounded-2xl border-2 border-amber-500/50 bg-amber-500/10 p-4" noValidate onSubmit={submit}>
      <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t("running_history.manual.title")}</h2>
      <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{t("running_history.manual.hint")}</p>
      {currentM !== null && currentM > 0 ? (
        <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
          {t("running_history.manual.current", { distance: formatDistance(currentM, locale) })}
        </p>
      ) : null}
      <label className="mt-3 block text-sm font-semibold text-slate-700 dark:text-slate-200" htmlFor={`${id}-km`}>
        {t("running_history.manual.label")}
      </label>
      <div className="mt-1 flex flex-wrap gap-2">
        <input
          aria-describedby={`${id}-status`}
          aria-invalid={state === "invalid"}
          className="min-h-12 w-36 rounded-xl border border-slate-300 bg-white px-3 text-lg font-bold tabular-nums text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
          dir="ltr"
          id={`${id}-km`}
          inputMode="decimal"
          onChange={(event) => {
            setText(event.target.value);
            if (state !== "saving") setState("idle");
          }}
          placeholder="5,00"
          type="text"
          value={text}
        />
        <button
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-5 font-bold text-amber-950 shadow-md shadow-amber-500/20 transition hover:brightness-105 disabled:opacity-50"
          disabled={state === "saving"}
          type="submit"
        >
          {state === "saving" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : null}
          {t("running_history.manual.save")}
        </button>
      </div>
      <p aria-live="polite" className="mt-2 min-h-5 text-sm" id={`${id}-status`}>
        {state === "invalid" ? (
          <span className="text-red-600 dark:text-red-400">
            {t("running_history.manual.invalid", {
              min: formatDecimal(MANUAL_DISTANCE_MIN_KM, locale, 2),
              max: formatDecimal(MANUAL_DISTANCE_MAX_KM, locale, 0),
            })}
          </span>
        ) : null}
        {state === "saved" ? (
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
            <Check aria-hidden className="h-4 w-4" />
            {t("running_history.manual.saved")}
          </span>
        ) : null}
        {state === "error" ? <span className="text-red-600 dark:text-red-400">{t("running_history.manual.error")}</span> : null}
      </p>
    </form>
  );
}
