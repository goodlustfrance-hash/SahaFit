"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ChevronDown,
  Info,
  Megaphone,
  MegaphoneOff,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Vibrate,
  VibrateOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { getHiitController, useHiitStore } from "../../service/hiit-controller";
import { formatClock, NO_VALUE } from "../../model/format";
import { useHiitCueFormatter } from "./use-cue-formatter";
import { selectIndex } from "./live-state";
import {
  CueToggle,
  GuidePanel,
  LiveAlerts,
  LiveRing,
  Ltr,
  MovePanel,
  PhaseBackdrop,
  PlanBar,
  TotalRemaining,
  toneOf,
  useLiveAttention,
  useScreenStateText,
} from "./live-parts";
import { FOCUSABLE_SELECTOR, trapTabTarget } from "./focus-trap";
import { intervalScreenReaderText, moveName, phaseLabel } from "./cue-texts";
import { useOnline } from "../use-online";
import { MoveVideo } from "../move-demo";
import { useFormatLabel } from "../labels";
import { useHiitMedia } from "../hiit-media-context";

import type { ReactNode, RefObject } from "react";
import type { HiitMediaMap } from "../move-media";
import type { CompiledPlan, HiitRun, PlanInterval } from "../../model/types";

import { cn } from "@/shared/lib/utils";
import { HoldButton } from "@/features/running/ui/live/hold-button";

export interface HiitLiveScreenProps {
  /**
   * Page data of the moves (thumbnails). Optional: by default the screen reads HiitMediaProvider of the /hiit page, and
   * without any it shows names and cues only.
   */
  media?: HiitMediaMap | null;
}

const noopSubscribe = () => () => undefined;
const vibrationSupported = () => typeof navigator !== "undefined" && typeof navigator.vibrate === "function";

/**
 * The view is modal (it covers the header, the bottom navigation and the footer): Tab and Shift+Tab stay inside it, and a
 * focus found behind it comes back in. Listens on the document, so a focus left on the page body is caught too.
 */
function useFocusTrap(active: boolean, root: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    if (!active) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      const view = root.current;
      if (event.key !== "Tab" || !view) return;
      const focusables = Array.from(view.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => element.tabIndex >= 0 && element.getClientRects().length > 0,
      );
      const current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const target = trapTabTarget(focusables, current, current !== null && view.contains(current), event.shiftKey);
      if (!target) return;
      event.preventDefault();
      target.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [active, root]);
}

/** iOS has no Vibration API: the toggle is only offered where it can do something. */
function useCanVibrate(): boolean {
  return useSyncExternalStore(noopSubscribe, vibrationSupported, () => false);
}

/**
 * While the focus view shows, the page behind must not scroll (a moving address bar would resize the view mid-interval).
 * Only then: the screen renders nothing without a live run, and the setup or summary below must scroll normally.
 */
function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, [active]);
}

function RoundButton({ children, disabled, label, onClick }: { children: ReactNode; disabled?: boolean; label: string; onClick(): void }) {
  return (
    <button
      aria-label={label}
      className={cn(
        "flex h-14 w-14 flex-none items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/25 transition",
        "hover:bg-white/15 active:scale-95 disabled:opacity-35 disabled:active:scale-100",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
        "[@media(orientation:landscape)_and_(max-height:540px)]:h-12 [@media(orientation:landscape)_and_(max-height:540px)]:w-12",
      )}
      disabled={disabled}
      onClick={onClick}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}

/** "Ensuite : Repos · 0:10", "Ensuite : Burpees", or the end of the session. */
function NextLine({ next, run }: { next: PlanInterval | null; run: HiitRun }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  let text: ReactNode;
  if (!next) text = t("hiit.live.next_end");
  else if (next.kind === "work") text = t("hiit.live.next", { what: moveName(t, locale, next.move, run.catalog) ?? NO_VALUE });
  else {
    text = t("hiit.live.next", {
      what: (
        <span>
          {phaseLabel(t, next.kind)} · <Ltr>{formatClock(next.durationMs)}</Ltr>
        </span>
      ),
    });
  }
  return <p className="truncate text-sm font-semibold text-white/80">{text}</p>;
}

/** What the lower half shows for the interval: the move being done, the move coming after a rest, or the guidance steps. */
interface IntervalContentProps {
  interval: PlanInterval | null;
  plan: CompiledPlan;
  run: HiitRun;
  media: HiitMediaMap | null;
  /** Opens a move's video over the screen (only given while online). */
  onWatch?(videoId: string, name: string): void;
}

function IntervalContent({ interval, plan, run, media, onWatch }: IntervalContentProps) {
  const t = useI18n();
  if (!interval) return <p className="text-center text-xl font-black">{t("hiit.live.phase.done")}</p>;
  const next = plan.intervals[interval.index + 1] ?? null;

  if (interval.kind === "work") {
    return (
      <>
        <MovePanel
          badge={interval.lastWork ? t("hiit.live.last_round") : null}
          catalog={run.catalog}
          media={media}
          move={interval.move}
          onWatch={onWatch}
        />
        <NextLine next={next} run={run} />
      </>
    );
  }
  if (interval.kind === "warmup" || interval.kind === "cooldown") {
    return (
      <>
        <GuidePanel kind={interval.kind} />
        <NextLine next={next} run={run} />
      </>
    );
  }
  // Prepare, rest, block rest: the move coming next, to get in position
  if (interval.nextMove) {
    const upcoming = next?.kind === "work" ? next : null;
    return (
      <MovePanel
        badge={upcoming?.lastWork ? t("hiit.live.last_round") : null}
        catalog={run.catalog}
        eyebrow={t("hiit.live.next_label")}
        large
        media={media}
        move={interval.nextMove}
        onWatch={onWatch}
      />
    );
  }
  return <NextLine next={next} run={run} />;
}

/**
 * The session in progress, as a full-screen focus view over the page and the bottom navigation: phase-coloured
 * background, countdown ring, the move with its cue and thumbnail, what comes next, the whole plan, and the controls
 * (pause / resume, previous, next, cue toggles, finish by holding). Everything is recomputed from the controller store;
 * the components that follow the clock select whole seconds or the interval index, so the screen re-renders at most
 * four times per second and the heavy parts (plan segments, move panel) once per interval.
 *
 * Fits 360 × 640 without scrolling (the ring takes the room left); on a short landscape screen the ring moves to the
 * left of the controls. Renders nothing without a live run (the page shows the setup or the summary instead).
 */
export function HiitLiveScreen({ media: mediaProp = null }: HiitLiveScreenProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const pageMedia = useHiitMedia();
  const media = mediaProp ?? pageMedia;
  const formatLabel = useFormatLabel();
  const run = useHiitStore((state) => state.run);
  const plan = useHiitStore((state) => state.plan);
  const recovered = useHiitStore((state) => state.recovered);
  const index = useHiitStore(selectIndex);
  const canVibrate = useCanVibrate();
  const screenState = useScreenStateText();
  const attention = useLiveAttention();
  const persistFailed = useHiitStore((state) => state.persistFailed);
  const online = useOnline();
  const [infoOpen, setInfoOpen] = useState(false);
  const [video, setVideo] = useState<{ videoId: string; name: string } | null>(null);
  const [srText, setSrText] = useState("");
  const mainButton = useRef<HTMLButtonElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const infoId = useId();
  const live = run !== null && plan !== null && run.status !== "finished";
  useHiitCueFormatter();
  useScrollLock(live);
  useFocusTrap(live, view);

  const interval = live && index >= 0 ? (plan.intervals[index] ?? null) : null;

  // Keyboard and screen reader users land on the main control of the focus view
  useEffect(() => {
    mainButton.current?.focus({ preventScroll: true });
  }, [live]);

  // The polite region changes once per interval (never every second): "Effort, tour 3 sur 8 : Burpees, 20 secondes."
  useEffect(() => {
    if (!live) return;
    setSrText(intervalScreenReaderText(t, locale, interval, plan, run.settings, run.catalog));
  }, [index, run?.id, live]);

  if (!live) return null;

  const controller = getHiitController();
  const paused = run.status === "paused";
  const done = index >= plan.intervals.length;
  const isLast = index >= plan.intervals.length - 1;
  const tone = toneOf(interval?.kind);
  const { sound, voice, vibration } = run.settings;
  const blockText =
    plan.blocks > 1 && interval?.block ? t("hiit.live.block", { value: <Ltr>{`${interval.block}/${plan.blocks}`}</Ltr> }) : null;

  let ringSubtitle: ReactNode = null;
  if (interval?.kind === "work" && interval.round !== null) {
    ringSubtitle = t("hiit.live.round", { value: <Ltr>{`${interval.round}/${run.settings.rounds}`}</Ltr> });
  } else if (interval?.kind === "block_rest" && interval.block !== null) {
    ringSubtitle = t("hiit.live.block_done", { value: <Ltr>{`${interval.block}/${plan.blocks}`}</Ltr> });
  }

  const togglePause = () => {
    // resume() must run inside the tap: it unlocks the audio and asks for the wake lock again
    if (paused) controller.resume();
    else controller.pause();
  };

  return (
    <div
      aria-label={t("hiit.live.screen_label")}
      aria-modal="true"
      className={cn(
        "fixed inset-0 z-[60] flex flex-col overflow-hidden text-white",
        "pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))]",
      )}
      ref={view}
      role="dialog"
    >
      <PhaseBackdrop paused={paused} tone={tone} />

      {/* Top bar: minimize (the session goes on, the mini bar leads back), format and block, time left, information */}
      <div className="relative flex items-center gap-2">
        {online ? (
          <Link
            aria-label={t("hiit.live.controls.minimize")}
            className="flex h-12 w-12 flex-none items-center justify-center rounded-full text-white/90 transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            href={`/${locale}`}
            title={t("hiit.live.controls.minimize")}
          >
            <ChevronDown aria-hidden className="h-6 w-6" />
          </Link>
        ) : (
          // Offline, another page needs a server request that fails: the browser would reload it and stop the session.
          // The control stays in place and says why in the information panel.
          <button
            aria-controls={infoId}
            aria-expanded={infoOpen}
            aria-label={t("hiit.live.controls.minimize")}
            className="flex h-12 w-12 flex-none items-center justify-center rounded-full text-white/40 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            onClick={() => setInfoOpen(true)}
            title={t("hiit.live.minimize_offline")}
            type="button"
          >
            <ChevronDown aria-hidden className="h-6 w-6" />
          </button>
        )}
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-xs font-black uppercase tracking-[0.25em] text-white/75">
            {formatLabel(run.settings.format)}
            {blockText && <> · {blockText}</>}
          </p>
          <p className="truncate">
            <TotalRemaining />
          </p>
        </div>
        <button
          aria-controls={infoId}
          aria-expanded={infoOpen}
          aria-label={t("hiit.live.controls.info")}
          className={cn(
            "relative flex h-12 w-12 flex-none items-center justify-center rounded-full text-white/90 transition hover:bg-white/10",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-white",
            infoOpen && "bg-white/15",
          )}
          onClick={() => setInfoOpen((open) => !open)}
          title={t("hiit.live.controls.info")}
          type="button"
        >
          <Info aria-hidden className="h-5 w-5" />
          {attention && <span aria-hidden className="absolute end-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-amber-300 ring-2 ring-black/30" />}
        </button>
      </div>

      {infoOpen && (
        <div
          className="absolute inset-x-4 top-[calc(max(0.5rem,env(safe-area-inset-top))+3.5rem)] z-10 mx-auto max-w-md rounded-2xl bg-slate-950/95 p-4 text-sm leading-relaxed shadow-2xl ring-1 ring-white/15"
          id={infoId}
          role="note"
        >
          <div className="flex items-start gap-3">
            <p className="min-w-0 flex-1">{t("hiit.web_notice")}</p>
            <button
              aria-label={t("hiit.live.controls.close")}
              className="-me-2 -mt-2 flex h-12 w-12 flex-none items-center justify-center rounded-full hover:bg-white/10"
              onClick={() => setInfoOpen(false)}
              type="button"
            >
              <X aria-hidden className="h-5 w-5" />
            </button>
          </div>
          {!online && <p className="mt-2 text-amber-200">{t("hiit.live.minimize_offline")}</p>}
          {screenState && <p className="mt-2 text-amber-200">{screenState}</p>}
          {persistFailed && <p className="mt-2 text-amber-200">{t("hiit.live.alerts.persist_failed")}</p>}
        </div>
      )}

      <div
        className={cn(
          "relative mt-1 flex min-h-0 flex-1 flex-col gap-3",
          "[@media(orientation:landscape)_and_(max-height:540px)]:flex-row [@media(orientation:landscape)_and_(max-height:540px)]:gap-6",
        )}
      >
        {/* Stage: alerts, phase, pause state, countdown ring (takes the room left) */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-2">
          <LiveAlerts onUnlockAudio={() => controller.unlockAudio()} soundWanted={sound || voice} />
          <div className="flex flex-wrap items-center justify-center gap-2">
            <p className="text-sm font-black uppercase tracking-[0.3em] text-white/95">
              {interval ? phaseLabel(t, interval.kind) : t("hiit.live.phase.done")}
            </p>
            <span role="status">
              {paused && (
                <span className="inline-flex items-center rounded-full bg-white px-3 py-0.5 text-xs font-black uppercase tracking-widest text-slate-900">
                  {t("hiit.live.paused")}
                </span>
              )}
            </span>
          </div>
          {recovered && paused && <p className="max-w-sm text-center text-xs leading-snug text-white/80">{t("hiit.live.recovered")}</p>}
          <LiveRing interval={interval} label={t("hiit.live.interval_left")} paused={paused} subtitle={ringSubtitle} tone={tone} />
        </div>

        {/* Move or guidance, what comes next, the whole plan, the controls */}
        <div
          className={cn(
            "mx-auto flex w-full max-w-md flex-none flex-col gap-3",
            "[@media(orientation:landscape)_and_(max-height:540px)]:mx-0 [@media(orientation:landscape)_and_(max-height:540px)]:w-[54%] [@media(orientation:landscape)_and_(max-height:540px)]:max-w-none [@media(orientation:landscape)_and_(max-height:540px)]:justify-center [@media(orientation:landscape)_and_(max-height:540px)]:gap-2",
          )}
        >
          <div className="flex min-h-[4.5rem] flex-col justify-center gap-1.5">
            <IntervalContent
              interval={interval}
              media={media}
              onWatch={online ? (videoId, name) => setVideo({ videoId, name }) : undefined}
              plan={plan}
              run={run}
            />
          </div>

          <PlanBar
            index={index}
            label={t("hiit.live.plan_progress")}
            plan={plan}
            valueText={t("hiit.live.plan_progress_value", { n: Math.min(index + 1, plan.intervals.length), total: plan.intervals.length })}
          />

          {/* Narrower gaps under 380 px: the pill keeps room for its longest label ("ПРОДОЛЖИТЬ") on a 360 px phone */}
          <div className="flex items-center justify-center gap-2 min-[380px]:gap-4">
            <RoundButton disabled={done} label={t("hiit.live.controls.previous")} onClick={() => controller.previous()}>
              <SkipBack aria-hidden className="h-6 w-6 rtl:rotate-180" fill="currentColor" />
            </RoundButton>
            {/* A pill that grows with its label ("Reprendre", "Продолжить"), never a circle the text overflows */}
            <button
              className={cn(
                "flex h-16 min-w-0 max-w-[13rem] flex-1 items-center justify-center gap-2 rounded-full px-4 text-amber-950",
                "bg-gradient-to-br from-[#fbbf24] to-[#f59e0b] shadow-xl shadow-black/30 ring-4 ring-white/25 transition active:scale-[0.97] rtl:bg-gradient-to-bl",
                "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white",
                "[@media(orientation:landscape)_and_(max-height:540px)]:h-14",
                paused && "ring-white/60",
              )}
              onClick={togglePause}
              ref={mainButton}
              type="button"
            >
              {paused ? (
                // The play glyph is never mirrored
                <Play aria-hidden className="h-7 w-7 flex-none" fill="currentColor" />
              ) : (
                <Pause aria-hidden className="h-7 w-7 flex-none" fill="currentColor" />
              )}
              <span className="truncate text-base font-black uppercase tracking-wide">
                {paused ? t("hiit.live.controls.resume") : t("hiit.live.controls.pause")}
              </span>
            </button>
            {/* From the last interval "next" would end the session: finishing is only done by holding the finish button */}
            <RoundButton disabled={isLast} label={t("hiit.live.controls.next")} onClick={() => controller.next()}>
              <SkipForward aria-hidden className="h-6 w-6 rtl:rotate-180" fill="currentColor" />
            </RoundButton>
          </div>

          <div className="flex items-center gap-2">
            <CueToggle
              active={sound}
              icon={Volume2}
              label={t("hiit.live.cues.sound")}
              offIcon={VolumeX}
              onClick={() => controller.setCuePrefs(!sound, voice, vibration)}
            />
            <CueToggle
              active={voice}
              icon={Megaphone}
              label={t("hiit.live.cues.voice")}
              offIcon={MegaphoneOff}
              onClick={() => controller.setCuePrefs(sound, !voice, vibration)}
            />
            {canVibrate && (
              <CueToggle
                active={vibration}
                icon={Vibrate}
                label={t("hiit.live.cues.vibration")}
                offIcon={VibrateOff}
                onClick={() => controller.setCuePrefs(sound, voice, !vibration)}
              />
            )}
            <HoldButton
              className="h-12 min-w-0 flex-1 rounded-2xl bg-white/90 px-3 text-sm font-black text-slate-900 shadow-lg transition active:scale-[0.99]"
              label={t("hiit.live.controls.finish_hold")}
              onConfirm={() => controller.finish()}
            >
              <Square aria-hidden className="h-4 w-4 flex-none" fill="currentColor" />
              {/* Label over its hint: the width is the longest line, not both side by side (fits 360 px in every locale) */}
              <span className="flex min-w-0 flex-col items-start leading-tight">
                <span className="max-w-full truncate">{t("hiit.live.controls.finish")}</span>
                <span className="max-w-full truncate text-[11px] font-semibold opacity-70">({t("hiit.live.controls.finish_hint")})</span>
              </span>
            </HoldButton>
          </div>
        </div>
      </div>

      {video && online && (
        <MoveVideoSheet
          name={video.name}
          onClose={() => {
            setVideo(null);
            mainButton.current?.focus({ preventScroll: true });
          }}
          videoId={video.videoId}
        />
      )}

      <p aria-live="polite" className="sr-only">
        {srText}
      </p>
    </div>
  );
}

/**
 * A move's video over the live screen, muted (the timer keeps speaking) with subtitles in the page language. The session
 * goes on behind it; the close button gets the focus, Escape closes it too.
 */
function MoveVideoSheet({ videoId, name, onClose }: { videoId: string; name: string; onClose(): void }) {
  const t = useI18n();
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    close.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      aria-label={String(t("hiit.demo.video_title", { name }))}
      className="absolute inset-x-3 top-[calc(max(0.5rem,env(safe-area-inset-top))+3.5rem)] z-20 mx-auto max-w-xl rounded-3xl bg-slate-950/95 p-3 shadow-2xl ring-1 ring-white/15"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
      role="group"
    >
      <div className="mb-2 flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate ps-1 font-black">{name}</p>
        <button
          aria-label={t("hiit.demo.close")}
          className="flex h-12 w-12 flex-none items-center justify-center rounded-full hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
          onClick={onClose}
          ref={close}
          type="button"
        >
          <X aria-hidden className="h-5 w-5" />
        </button>
      </div>
      <MoveVideo creditClassName="text-amber-300 hover:text-amber-200" muted title={name} videoId={videoId} />
      <p className="mt-1 px-1 text-xs leading-snug text-white/75">{t("hiit.demo.timer_runs")}</p>
    </div>
  );
}
