"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Dumbbell, Minus, Plus } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { ACCURATE_REPS, estimateOneRepMax, ONE_REP_MAX_FORMULAS, percentTable, REPS_RANGE, roundLoad } from "../model/one-rep-max";

import type { TrainingGoal } from "../model/one-rep-max";

import { cn } from "@/shared/lib/utils";

type Unit = "kg" | "lb";

const STORAGE_KEY = "sahafit.one-rep-max";
const FORMULA_NAMES: Record<(typeof ONE_REP_MAX_FORMULAS)[number], string> = {
  epley: "Epley",
  brzycki: "Brzycki",
  lombardi: "Lombardi",
  mayhew: "Mayhew",
  oconner: "O'Conner",
  wathan: "Wathan",
  lander: "Lander",
};
// Literal classes for Tailwind
const GOAL_STYLES: Record<TrainingGoal, string> = {
  strength: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-200",
  hypertrophy: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200",
  endurance: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200",
};

/** One-rep max from a set (load × repetitions), with the training loads from 100 % to 50 % of it. */
export function OneRepMaxCalculator() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [unit, setUnit] = useState<Unit>("kg");
  const [weightText, setWeightText] = useState("");
  const [reps, setReps] = useState(5);

  // The last set typed on this device (a convenience, nothing is sent)
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as { unit?: Unit; weight?: string; reps?: number } | null;
      if (saved?.unit === "kg" || saved?.unit === "lb") setUnit(saved.unit);
      if (typeof saved?.weight === "string") setWeightText(saved.weight);
      if (typeof saved?.reps === "number" && saved.reps >= REPS_RANGE.min && saved.reps <= REPS_RANGE.max) setReps(saved.reps);
    } catch {
      // Storage unavailable: start empty
    }
  }, []);

  const save = (next: { unit?: Unit; weight?: string; reps?: number }) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ unit, weight: weightText, reps, ...next }));
    } catch {
      // Not kept for next time
    }
  };

  const weight = Number(weightText.replace(",", "."));
  const estimate = weightText.trim() !== "" && weight > 0 && weight <= 1000 ? estimateOneRepMax(weight, reps) : null;
  const oneRepMax = estimate ? roundLoad(estimate.oneRepMax, unit) : null;
  const format = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 1 });
  const changeReps = (value: number) => {
    const next = Math.max(REPS_RANGE.min, Math.min(REPS_RANGE.max, value));
    setReps(next);
    save({ reps: next });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-white p-4 shadow-xl dark:bg-gray-800 sm:p-8">
        <div aria-label={t("one_rep_max.unit")} className="grid grid-cols-2 gap-1 rounded-2xl bg-gray-100 p-1 dark:bg-gray-900" role="radiogroup">
          {(["kg", "lb"] as const).map((option) => (
            <button
              aria-checked={unit === option}
              className={cn(
                "min-h-10 rounded-xl text-sm font-bold transition",
                unit === option ? "bg-amber-500 text-amber-950 shadow" : "text-gray-600 dark:text-gray-300",
              )}
              key={option}
              onClick={() => {
                setUnit(option);
                save({ unit: option });
              }}
              role="radio"
              type="button"
            >
              {option}
            </button>
          ))}
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-semibold text-gray-700 dark:text-gray-200">{t("one_rep_max.weight_label")}</span>
            <span className="mt-2 flex items-center gap-2">
              <input
                className="w-full min-w-0 rounded-2xl border border-gray-300 bg-white px-4 py-3 text-center text-2xl font-black text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                inputMode="decimal"
                min={0}
                onChange={(event) => {
                  setWeightText(event.target.value);
                  save({ weight: event.target.value });
                }}
                placeholder={unit === "kg" ? "80" : "175"}
                type="number"
                value={weightText}
              />
              <span className="text-lg font-bold text-gray-500 dark:text-gray-400">{unit}</span>
            </span>
          </label>

          <div>
            <span className="text-sm font-semibold text-gray-700 dark:text-gray-200" id="reps-label">
              {t("one_rep_max.reps_label")}
            </span>
            <div aria-labelledby="reps-label" className="mt-2 flex items-center gap-2" role="group">
              <button
                aria-label="−1"
                className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl border border-gray-300 text-gray-800 disabled:opacity-40 dark:border-gray-600 dark:text-gray-100"
                disabled={reps <= REPS_RANGE.min}
                onClick={() => changeReps(reps - 1)}
                type="button"
              >
                <Minus aria-hidden className="h-5 w-5" />
              </button>
              <span className="flex-1 text-center text-3xl font-black tabular-nums text-gray-900 dark:text-white">{reps}</span>
              <button
                aria-label="+1"
                className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl border border-gray-300 text-gray-800 disabled:opacity-40 dark:border-gray-600 dark:text-gray-100"
                disabled={reps >= REPS_RANGE.max}
                onClick={() => changeReps(reps + 1)}
                type="button"
              >
                <Plus aria-hidden className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-gray-500 dark:text-gray-400">{t("one_rep_max.reps_hint")}</p>
      </section>

      {estimate && oneRepMax !== null ? (
        <>
          <section
            aria-live="polite"
            className="rounded-3xl bg-gradient-to-br from-[#1c1917] via-[#292524] to-[#451a03] p-6 text-center text-white shadow-xl rtl:bg-gradient-to-bl"
          >
            <Dumbbell aria-hidden className="mx-auto h-8 w-8 text-amber-400" />
            <h2 className="mt-2 text-sm font-bold uppercase tracking-wide text-amber-200">{t("one_rep_max.result_title")}</h2>
            <p className="mt-1 text-6xl font-black tabular-nums" dir="ltr">
              {format(oneRepMax)} <span className="text-2xl text-white/70">{unit}</span>
            </p>
            <p className="mt-2 text-sm text-white/85">{t("one_rep_max.result_text", { load: format(oneRepMax), unit })}</p>
            {reps > ACCURATE_REPS && (
              <p className="mx-auto mt-3 flex max-w-md items-start gap-2 rounded-2xl bg-amber-400/15 p-3 text-start text-sm text-amber-100">
                <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
                {t("one_rep_max.rough")}
              </p>
            )}
          </section>

          <section className="rounded-3xl bg-white p-4 shadow-xl dark:bg-gray-800 sm:p-8">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t("one_rep_max.table_title")}</h2>
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="text-start text-[10px] uppercase tracking-wide text-gray-500 dark:text-gray-400 sm:text-xs">
                  <th className="py-2 pe-2 text-start font-semibold">{t("one_rep_max.col_percent")}</th>
                  <th className="py-2 pe-2 text-start font-semibold">{t("one_rep_max.col_load")}</th>
                  <th className="py-2 pe-2 text-start font-semibold">{t("one_rep_max.col_reps")}</th>
                  <th className="py-2 pe-2 text-start font-semibold">{t("one_rep_max.col_goal")}</th>
                </tr>
              </thead>
              <tbody>
                {percentTable(estimate.oneRepMax, unit).map((row) => (
                  <tr className="border-t border-gray-100 dark:border-gray-700" key={row.percent}>
                    <td className="whitespace-nowrap py-2.5 pe-2 font-bold tabular-nums text-gray-900 dark:text-white" dir="ltr">
                      {row.percent} %
                    </td>
                    <td className="whitespace-nowrap py-2.5 pe-2 font-bold tabular-nums text-gray-900 dark:text-white" dir="ltr">
                      {format(row.load)} {unit}
                    </td>
                    <td className="whitespace-nowrap py-2.5 pe-2 tabular-nums text-gray-600 dark:text-gray-300" dir="ltr">
                      {t("one_rep_max.reps_approx", { reps: row.reps })}
                    </td>
                    <td className="py-2.5">
                      <span className={cn("inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold sm:text-xs", GOAL_STYLES[row.goal])}>
                        {t(`one_rep_max.goals.${row.goal}`)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="mt-5 space-y-2">
              {(["strength", "hypertrophy", "endurance"] as const).map((goal) => (
                <li className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-200" key={goal}>
                  <span className={cn("mt-0.5 inline-block flex-none rounded-full px-2 py-0.5 text-xs font-bold", GOAL_STYLES[goal])}>
                    {t(`one_rep_max.goals.${goal}`)}
                  </span>
                  <span>{t(`one_rep_max.goal_help.${goal}`)}</span>
                </li>
              ))}
            </ul>

            <details className="mt-5 rounded-2xl bg-gray-50 p-4 dark:bg-gray-900">
              <summary className="cursor-pointer font-semibold text-gray-800 dark:text-gray-100">{t("one_rep_max.formulas_title")}</summary>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                {ONE_REP_MAX_FORMULAS.map((formula) => (
                  <div className="flex justify-between gap-2" key={formula}>
                    <dt className="text-gray-600 dark:text-gray-300">{FORMULA_NAMES[formula]}</dt>
                    <dd className="font-bold tabular-nums text-gray-900 dark:text-white" dir="ltr">
                      {format(roundLoad(estimate.byFormula[formula], unit))}
                    </dd>
                  </div>
                ))}
              </dl>
            </details>
          </section>
        </>
      ) : (
        <p className="rounded-3xl border border-dashed border-gray-300 p-6 text-center text-sm text-gray-600 dark:border-gray-600 dark:text-gray-300">
          {t("one_rep_max.empty")}
        </p>
      )}

      <p className="flex items-start gap-2 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
        <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
        {t("one_rep_max.safety")}
      </p>
    </div>
  );
}
