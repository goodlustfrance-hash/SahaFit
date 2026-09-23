"use client";

import { useEffect, useId, useState } from "react";
import { ChevronDown, Ruler } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { calibrationFromRun, manualCalibration, pickCalibrationRun } from "./step-calibration";
import { parseDecimalInput } from "./setup-model";
import { hintClass, inputClass, sectionClass, secondaryButtonClass } from "../styles";
import { formatCount, formatStepLength } from "../format-ui";
import { getRunRepository } from "../../service/run-storage";
import { formatDistance } from "../../model/format";

import type { CalibrationCandidate, StoredStepLength } from "./step-calibration";

import { cn } from "@/shared/lib/utils";

interface StepLengthCardProps {
  ownerKnown: boolean;
  ownerId: string | null;
  value: StoredStepLength | null;
  onSave(value: StoredStepLength | null): Promise<boolean>;
}

/**
 * Calibration of the step length. It lets a treadmill run estimate its distance from the steps, and an outdoor run
 * without step sensor estimate its steps from the distance. Without calibration nothing is estimated.
 */
export function StepLengthCard({ ownerKnown, ownerId, value, onSave }: StepLengthCardProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const distanceId = useId();
  const stepsId = useId();
  const [open, setOpen] = useState(false);
  const [distanceText, setDistanceText] = useState("");
  const [stepsText, setStepsText] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "saved"; text: string } | null>(null);
  const [candidate, setCandidate] = useState<CalibrationCandidate | null>(null);

  // Offer the latest run where the GPS distance and the measured steps cover the same time
  useEffect(() => {
    if (!open || !ownerKnown) return;
    let cancelled = false;
    getRunRepository()
      .listSessions(ownerId)
      .then((headers) => {
        if (!cancelled) setCandidate(pickCalibrationRun(headers));
      })
      .catch(() => {
        if (!cancelled) setCandidate(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, ownerKnown, ownerId]);

  const save = async (next: StoredStepLength | null) => {
    const ok = await onSave(next);
    setMessage(ok ? { kind: "saved", text: next ? t("running.step_length.saved") : t("running.step_length.cleared") } : { kind: "error", text: t("running.step_length.save_error") });
  };

  const saveManual = () => {
    const distanceM = parseDecimalInput(distanceText);
    const steps = parseDecimalInput(stepsText);
    const usable = distanceM !== null && steps !== null && Number.isInteger(steps);
    const calibration = usable ? manualCalibration(distanceM, steps, Date.now()) : null;
    if (!calibration) {
      setMessage({ kind: "error", text: t("running.step_length.invalid") });
      return;
    }
    void save(calibration);
  };

  return (
    <section className={sectionClass}>
      <button
        aria-expanded={open}
        className="flex min-h-12 w-full items-center gap-3 text-start"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <Ruler aria-hidden className={cn("h-5 w-5 flex-none", value ? "text-amber-500" : "text-slate-400")} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-slate-900 dark:text-white">{t("running.step_length.title")}</span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            {value ? (
              <>
                <span dir="ltr">{formatStepLength(value.stepLengthM, locale)}</span> · {t("running.step_length.per_step")}
              </>
            ) : (
              t("running.step_length.not_calibrated")
            )}
          </span>
        </span>
        <ChevronDown aria-hidden className={cn("h-5 w-5 flex-none text-slate-400 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="mt-3 space-y-4 border-t border-slate-100 pt-4 dark:border-slate-700/60">
          <p className={hintClass}>{t("running.step_length.explanation")}</p>

          {candidate && (
            <div className="rounded-xl bg-amber-500/10 p-3">
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {t("running.step_length.from_run", {
                  date: new Date(candidate.startedAt).toLocaleDateString(locale, { day: "numeric", month: "long", numberingSystem: "latn" }),
                })}{" "}
                <span className="font-semibold" dir="ltr">
                  {formatDistance(candidate.distanceM, locale)} · {t("running.units.steps", { n: formatCount(candidate.steps, locale) })} ·{" "}
                  {formatStepLength(candidate.stepLengthM, locale)}
                </span>
              </p>
              <button className={cn(secondaryButtonClass, "mt-2 w-full")} onClick={() => void save(calibrationFromRun(candidate, Date.now()))} type="button">
                {t("running.step_length.use_run")}
              </button>
            </div>
          )}

          <div>
            <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">{t("running.step_length.manual_title")}</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300" htmlFor={distanceId}>
                  {t("running.step_length.distance_label")}
                </label>
                <input
                  className={inputClass}
                  dir="ltr"
                  id={distanceId}
                  inputMode="decimal"
                  onChange={(event) => setDistanceText(event.target.value)}
                  placeholder="100"
                  value={distanceText}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300" htmlFor={stepsId}>
                  {t("running.step_length.steps_label")}
                </label>
                <input
                  className={inputClass}
                  dir="ltr"
                  id={stepsId}
                  inputMode="numeric"
                  onChange={(event) => setStepsText(event.target.value)}
                  placeholder="130"
                  value={stepsText}
                />
              </div>
            </div>
            <button className={cn(secondaryButtonClass, "mt-3 w-full")} onClick={saveManual} type="button">
              {t("running.step_length.save")}
            </button>
          </div>

          {value && (
            <button
              className="min-h-12 w-full text-sm font-semibold text-slate-500 underline-offset-2 hover:underline dark:text-slate-400"
              onClick={() => void save(null)}
              type="button"
            >
              {t("running.step_length.clear")}
            </button>
          )}

          {message && (
            <p
              className={cn("text-sm font-semibold", message.kind === "error" ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400")}
              role="status"
            >
              {message.text}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
