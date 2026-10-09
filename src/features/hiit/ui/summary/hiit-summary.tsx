"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, CircleAlert, CircleCheck, CloudOff, History, Info, Plus, RotateCcw, Smartphone, Trophy } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { MoveThumb } from "../setup/moves-section";
import { calorieView, completedSets, movesNotSaved, notSavedReason, roundsParts, saveMessage } from "./summary-model";
import { RatingStars } from "./rating-stars";
import { useOnline } from "../use-online";
import { primaryButtonClass, secondaryButtonClass, sectionClass, legendClass, hintClass } from "../styles";
import { catalogSnapshot } from "../move-media";
import { useFormatLabel } from "../labels";
import { useHiitMedia, useHiitMediaStatus, useMoveText } from "../hiit-media-context";
import { getHiitController, useHiitStore } from "../../service/hiit-controller";
import { isStartable, sanitizeSettings } from "../../model/settings";
import { isHiitMoveKey } from "../../model/hiit-moves";
import { formatClock, NO_VALUE } from "../../model/format";
import { hiitHref, hiitRepeatHref, hiitSessionHref, showOnHiitPage } from "../../hiit-paths";

import type { ReactNode } from "react";
import type { RunTrackerPhase } from "@/features/running/service/run-tracker";
import type { ProfileWeight } from "../setup/weight-line";
import type { HiitHistoryEntry } from "../../service/hiit-storage";
import type { SaveMessage } from "./summary-model";

import { cn } from "@/shared/lib/utils";
import { formatNumber } from "@/features/running/ui/format-ui";
import { useRunTracker } from "@/features/running/service/use-run-tracker";

const RUN_IN_PROGRESS: ReadonlySet<RunTrackerPhase> = new Set(["recording", "paused", "finishing"]);

type SecondaryKey = "rest" | "paused" | "warmup" | "cooldown";

interface HiitSummaryProps {
  entry: HiitHistoryEntry;
  /** Shown right after the finish (not reopened from a link). */
  isNew: boolean;
  weight: ProfileWeight;
  signedIn: boolean;
  /** False while the auth session is still loading: whether the user is signed in is not known yet. */
  ownerKnown: boolean;
  /** Asks the workout sync (serialized, see use-hiit-workout-sync.ts). */
  requestSync(): void;
}

function Metric({ label, value, unit, hint, className }: { label: string; value: string; unit?: string; hint?: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl bg-slate-50 p-3 dark:bg-slate-900/60", className)}>
      <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-0.5">
        <span className="font-mono text-2xl font-black tabular-nums text-slate-900 dark:text-white" dir="ltr">
          {value}
        </span>
        {unit && value !== NO_VALUE && <span className="ms-1 text-sm font-bold text-slate-500 dark:text-slate-400">{unit}</span>}
        {hint && <span className="mt-0.5 block text-[11px] leading-snug text-slate-500 dark:text-slate-400">{hint}</span>}
      </dd>
    </div>
  );
}

const SAVE_ICONS: Record<SaveMessage, typeof CircleCheck> = {
  save_account: CircleCheck,
  save_offline: CloudOff,
  save_guest: Smartphone,
  save_device: Smartphone,
  save_nothing: Info,
  save_failed: CircleAlert,
};

/**
 * Summary of a finished session (auto-saved at the finish: nothing to click to keep it). Numbers come from the stored
 * summary (only what was really lived), calories only with a real weight, and the optional feeling is saved with the
 * workout session. Also reopened later from ?session=<id> on this device.
 */
export function HiitSummary({ entry, isNew, weight, signedIn, ownerKnown, requestSync }: HiitSummaryProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const online = useOnline();
  const media = useHiitMedia();
  const library = useHiitMediaStatus();
  const moveText = useMoveText();
  const formatLabel = useFormatLabel();
  const tracker = useRunTracker();
  const storeRun = useHiitStore((state) => state.run);
  /** A session runs in another tab or window: no repeat or new session from here (start() would refuse). */
  const elsewhere = useHiitStore((state) => state.elsewhere);
  const [rating, setRating] = useState<number | null>(entry.rating);
  const [ratingFailed, setRatingFailed] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const recordedFor = useRef<string | null>(null);

  const summary = entry.summary;
  const liveRunActive = storeRun !== null && storeRun.status !== "finished" && storeRun.id !== entry.id;
  const calories = calorieView(summary, entry.kcal, weight);
  const rounds = roundsParts(summary);
  const notSaved = entry.saveStatus === "saved" ? movesNotSaved(summary, entry.catalog) : [];
  // "Not in the library yet" only when the library read now confirms it; otherwise a sentence that claims no cause
  const notSavedKey = notSavedReason(notSaved, library.status === "ok" ? media : null) === "missing" ? "moves_not_saved" : "moves_not_linked";
  const message = saveMessage(entry.saveStatus, { signedIn, online, ownerKnown });
  const SaveIcon = SAVE_ICONS[message];
  const started = new Date(entry.startedAt);
  const when = t("hiit.summary.when", {
    format: formatLabel(entry.format),
    date: started.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", numberingSystem: "latn" }),
    time: started.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", numberingSystem: "latn" }),
  });

  useEffect(() => setRating(entry.rating), [entry.id, entry.rating]);

  // Right after the finish: the heading takes the focus (screen readers hear the result), and the account gets the
  // session. Once per summary shown (the summary is keyed by the entry id)
  useEffect(() => {
    if (!isNew) return;
    headingRef.current?.focus();
    if (entry.saveStatus === "saved") requestSync();
  }, [entry.id, isNew]);

  // Calories computed now from the profile weight are kept with the session, so they do not depend on a later weight
  const record = calories.kind === "estimated" ? calories.record : null;
  useEffect(() => {
    if (!record || recordedFor.current === entry.id) return;
    recordedFor.current = entry.id;
    getHiitController().recordCalories(entry.id, record);
  }, [record, entry.id]);

  const rate = (value: number | null) => {
    const ok = getHiitController().setRating(value, entry.id);
    setRatingFailed(!ok);
    if (ok) setRating(value);
  };

  const repeatInSetup = () => showOnHiitPage(hiitRepeatHref(locale, entry.id), "push");

  // Same settings, started inside this tap; the setup opens instead when a run is recording or the exercise library
  // could not be read (it warns first: the moves would not be saved as exercises)
  const repeat = () => {
    const settings = sanitizeSettings(entry.settings, { isKnownMove: isHiitMoveKey });
    if (RUN_IN_PROGRESS.has(tracker.phase) || !isStartable(settings) || library.status !== "ok") {
      repeatInSetup();
      return;
    }
    try {
      getHiitController().start(settings, catalogSnapshot(settings.moves, media));
      showOnHiitPage(hiitHref(locale), "push");
    } catch {
      repeatInSetup();
    }
  };

  const newSession = () => {
    // Only closes a finished run (what was saved stays saved); a session in progress is never touched from here
    if (getHiitController().store.getState().run?.status === "finished") getHiitController().discard();
    showOnHiitPage(hiitHref(locale), "push");
  };

  // Rest and pauses always (0:00 is a real value), warm-up and cool-down only when the session had one
  const secondary: Array<[SecondaryKey, number]> = [
    ["rest", summary.restMs],
    ["paused", summary.pausedMs],
  ];
  if (summary.warmupMs > 0) secondary.push(["warmup", summary.warmupMs]);
  if (summary.cooldownMs > 0) secondary.push(["cooldown", summary.cooldownMs]);

  let kcalHint: string | null = null;
  if (calories.kind === "estimated") {
    kcalHint =
      calories.weightKg !== null
        ? t("hiit.summary.kcal_estimated", { weight: formatNumber(calories.weightKg, locale, 1) })
        : t("hiit.summary.kcal_estimated_saved");
  } else if (calories.reason === "guest") kcalHint = t("hiit.summary.kcal_guest");
  else if (calories.reason === "missing") kcalHint = t("hiit.summary.kcal_missing");
  else if (calories.reason === "error") kcalHint = t("hiit.summary.kcal_error");
  else if (calories.reason === "loading") kcalHint = t("hiit.summary.kcal_loading");
  else if (calories.reason === "no_effort") kcalHint = t("hiit.summary.kcal_no_effort");

  return (
    <article className="space-y-4">
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#78350f] via-[#92400e] to-[#b45309] p-5 text-white shadow-lg rtl:bg-gradient-to-bl">
        <Trophy aria-hidden className="absolute -bottom-5 -end-3 h-28 w-28 -rotate-12 text-white/15" />
        <h1 className="text-2xl font-black tracking-tight outline-none" ref={headingRef} tabIndex={-1}>
          {summary.completedPlan ? t("hiit.summary.title_complete") : t("hiit.summary.title_partial")}
        </h1>
        <p className="mt-1 text-sm text-white">{when}</p>
      </header>

      <section className={sectionClass}>
        <dl className="grid grid-cols-2 gap-2">
          <Metric hint={t("hiit.summary.elapsed_hint")} label={t("hiit.summary.elapsed")} value={formatClock(summary.elapsedMs)} />
          <Metric hint={t("hiit.summary.active_hint")} label={t("hiit.summary.active")} value={formatClock(summary.activeMs)} />
          <Metric label={t("hiit.summary.effort")} value={formatClock(summary.effortMs)} />
          <Metric label={t("hiit.summary.rounds")} value={t("hiit.summary.rounds_value", { done: rounds.done, planned: rounds.planned })} />
          <Metric
            className="col-span-2"
            hint={kcalHint}
            label={t("hiit.summary.calories")}
            unit="kcal"
            value={calories.kind === "estimated" ? formatNumber(calories.activeKcal, locale) : NO_VALUE}
          />
        </dl>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          {secondary.map(([key, ms]) => (
            <div className="flex items-baseline justify-between gap-2" key={key}>
              <dt className="text-slate-500 dark:text-slate-400">{t(`hiit.summary.${key}`)}</dt>
              <dd className="font-mono font-bold tabular-nums text-slate-800 dark:text-slate-100" dir="ltr">
                {formatClock(ms)}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {summary.perMove.length > 0 && (
        <section aria-labelledby="hiit-per-move" className={sectionClass}>
          <h2 className={legendClass} id="hiit-per-move">
            {t("hiit.summary.per_move")}
          </h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-700/60">
            {summary.perMove.map((move, index) => {
              const own = Object.prototype.hasOwnProperty.call(entry.catalog, move.move) ? entry.catalog[move.move] : null;
              const text = moveText(move.move, locale === "fr" ? own?.nameFr : own?.nameEn);
              return (
                <li className="flex items-center gap-3 py-2" key={`${move.move}-${index}`}>
                  <MoveThumb className="h-10 w-10" moveKey={move.move} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug text-slate-900 dark:text-white">{text.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t("hiit.summary.sets", { count: completedSets(move.sets) })}</p>
                  </div>
                  <span className="font-mono text-lg font-black tabular-nums text-slate-900 dark:text-white" dir="ltr">
                    {formatClock(move.effortMs)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className={cn(sectionClass, "space-y-2")}>
        <p
          className={cn(
            "flex items-start gap-2 text-sm font-semibold leading-relaxed",
            message === "save_failed" ? "text-rose-700 dark:text-rose-300" : "text-slate-800 dark:text-slate-100",
          )}
          role={message === "save_failed" ? "alert" : "status"}
        >
          <SaveIcon
            aria-hidden
            className={cn(
              "mt-0.5 h-5 w-5 flex-none",
              message === "save_account" ? "text-emerald-500" : message === "save_failed" ? "text-rose-500" : "text-amber-500",
            )}
          />
          {t(`hiit.summary.${message}`)}
        </p>
        {notSaved.length > 0 && <p className={hintClass}>{t(`hiit.summary.${notSavedKey}`)}</p>}
        {ownerKnown && !signedIn && entry.saveStatus === "saved" && (
          <Link
            className="inline-flex min-h-12 items-center text-sm font-bold text-amber-700 !no-underline dark:text-amber-400"
            href={`/${locale}/auth/signin?${new URLSearchParams({ redirect: hiitSessionHref(locale, entry.id) })}`}
          >
            {t("hiit.weight.sign_in")}
          </Link>
        )}
      </section>

      {entry.saveStatus !== "nothing_to_save" && (
        <section aria-labelledby="hiit-rating" className={sectionClass}>
          <h2 className={legendClass} id="hiit-rating">
            {t("hiit.summary.rating_legend")}
          </h2>
          <p className={cn(hintClass, "mb-1")}>{t("hiit.summary.rating_hint")}</p>
          <RatingStars onChange={rate} value={rating} />
          {ratingFailed && (
            <p className="mt-1 text-sm font-semibold text-rose-600 dark:text-rose-400" role="alert">
              {t("hiit.summary.rating_error")}
            </p>
          )}
          {!ratingFailed && entry.ratingPending === true && (
            <p className={cn(hintClass, "mt-1")} role="status">
              {t("hiit.summary.rating_pending")}
            </p>
          )}
        </section>
      )}

      <div className="space-y-2 pb-2">
        {liveRunActive ? (
          <button className={primaryButtonClass} onClick={() => showOnHiitPage(hiitHref(locale), "push")} type="button">
            <ChevronLeft aria-hidden className="h-6 w-6 rtl:rotate-180" />
            {t("hiit.summary.back_to_live")}
          </button>
        ) : elsewhere ? (
          <p
            className="rounded-2xl border border-amber-400/60 bg-amber-50 p-3 text-sm font-semibold leading-relaxed text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100"
            role="status"
          >
            {t("hiit.start.run_active_elsewhere")}
          </p>
        ) : (
          <>
            <button className={primaryButtonClass} onClick={repeat} type="button">
              <RotateCcw aria-hidden className="h-6 w-6" />
              {t("hiit.summary.repeat")}
            </button>
            <button className={cn(secondaryButtonClass, "w-full")} onClick={newSession} type="button">
              <Plus aria-hidden className="h-5 w-5" />
              {t("hiit.summary.new_session")}
            </button>
          </>
        )}
        <Link className={cn(secondaryButtonClass, "w-full !no-underline")} href={`/${locale}/profile`}>
          <History aria-hidden className="h-5 w-5" />
          {t("hiit.summary.history")}
        </Link>
      </div>
    </article>
  );
}
