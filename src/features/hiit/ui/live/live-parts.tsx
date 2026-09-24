"use client";

import { memo } from "react";
import { Save, SunDim, Volume2, VolumeX } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { useHiitStore } from "../../service/hiit-controller";
import { formatCountdown, NO_VALUE } from "../../model/format";
import {
  countdownText,
  selectCountdownSeconds,
  selectGuideStep,
  selectPlanPermille,
  selectRemainingMs,
  selectTotalRemainingSeconds,
} from "./live-state";
import { moveCue, moveName } from "./cue-texts";
import { moveDemo } from "../move-media";
import { MoveDemoPhotos, PlayBadge } from "../move-demo";

import type { CSSProperties, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { HiitMediaMap } from "../move-media";
import type { CompiledPlan, HiitCatalogEntry, IntervalKind, PlanInterval } from "../../model/types";

import { cn } from "@/shared/lib/utils";

// ---------------------------------------------------------------------------------------------------------------
// Phase colours
// ---------------------------------------------------------------------------------------------------------------

/** Colour family of an interval: effort amber → red, rest emerald / teal, getting ready slate, block rest indigo, cool-down sky. */
export type LiveTone = "calm" | "work" | "rest" | "block" | "cool";

export function toneOf(kind: IntervalKind | null | undefined): LiveTone {
  switch (kind) {
    case "work":
      return "work";
    case "rest":
      return "rest";
    case "block_rest":
      return "block";
    case "cooldown":
      return "cool";
    default:
      return "calm";
  }
}

/** Deep gradients: white text keeps at least a 4.5:1 contrast at the top of each of them. */
const BACKDROP: Record<LiveTone, string> = {
  calm: "bg-gradient-to-b from-[#334155] via-[#1e293b] to-[#020617]",
  work: "bg-gradient-to-b from-[#b45309] via-[#9a3412] to-[#450a0a]",
  rest: "bg-gradient-to-b from-[#047857] via-[#115e59] to-[#042f2e]",
  block: "bg-gradient-to-b from-[#4338ca] via-[#312e81] to-[#1e1b4b]",
  cool: "bg-gradient-to-b from-[#0369a1] via-[#0c4a6e] to-[#020617]",
};

/** Ring colour of each tone (light shades that stand out on the matching background). */
export const RING_ACCENT: Record<LiveTone, string> = {
  calm: "#fbbf24",
  work: "#fde68a",
  rest: "#6ee7b7",
  block: "#a5b4fc",
  cool: "#7dd3fc",
};

const SEGMENT: Record<IntervalKind, string> = {
  prepare: "bg-slate-400/80",
  warmup: "bg-slate-300/80",
  work: "bg-amber-400",
  rest: "bg-emerald-400",
  block_rest: "bg-indigo-400",
  cooldown: "bg-sky-400",
};

const TONES: readonly LiveTone[] = ["calm", "work", "rest", "block", "cool"];

/** Full-screen background of the phase; the colours cross-fade at each change (no fade with reduced motion). */
export const PhaseBackdrop = memo(function PhaseBackdrop({ tone, paused }: { tone: LiveTone; paused: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden bg-slate-950">
      {TONES.map((item) => (
        <div
          className={cn(
            "absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none",
            BACKDROP[item],
            item === tone ? "opacity-100" : "opacity-0",
          )}
          key={item}
        />
      ))}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,rgba(255,255,255,0.14),transparent_62%)]" />
      <div className={cn("absolute inset-0 bg-black/40 transition-opacity duration-500 motion-reduce:transition-none", paused ? "opacity-100" : "opacity-0")} />
    </div>
  );
});

// ---------------------------------------------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------------------------------------------

/** Digits always left-to-right, also in Arabic. */
export function Ltr({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("tabular-nums", className)} dir="ltr">
      {children}
    </span>
  );
}

const RING_RADIUS = 46;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** Countdown size relative to the ring (container query units), by number of characters: "17", "0:45", "10:00". */
function countdownStyle(text: string): CSSProperties {
  const size = text.length <= 2 ? 36 : text.length <= 4 ? 26 : 21;
  return { fontSize: `min(${size}cqmin, ${size / 3.6}rem)` };
}

interface LiveRingProps {
  interval: PlanInterval | null;
  tone: LiveTone;
  paused: boolean;
  label: string;
  /** Line under the countdown (round, block). */
  subtitle?: ReactNode;
}

/**
 * Countdown of the current interval inside a ring that empties as the interval goes. Only this component follows the
 * 250 ms ticks. No aria-live: a screen reader is told about each new interval by the region of the live screen, never
 * every second. The ring fills the room left by the rest of the screen (container query units size the digits).
 */
export function LiveRing({ interval, tone, paused, label, subtitle }: LiveRingProps) {
  const remainingMs = useHiitStore(selectRemainingMs);
  const seconds = useHiitStore(selectCountdownSeconds);
  const duration = interval?.durationMs ?? 0;
  const ratio = duration > 0 ? Math.min(1, Math.max(0, remainingMs / duration)) : 0;
  const text = interval ? countdownText(seconds) : NO_VALUE;

  return (
    <div
      aria-label={label}
      className="relative flex min-h-[6rem] w-full max-w-[21rem] flex-1 items-center justify-center"
      role="timer"
      style={{ containerType: "size" }}
    >
      <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 100 100">
        <circle className="text-white/15" cx="50" cy="50" fill="none" r={RING_RADIUS} stroke="currentColor" strokeWidth="5" />
        {interval && (
          <circle
            className="transition-[stroke-dashoffset] duration-300 ease-linear motion-reduce:transition-none"
            cx="50"
            cy="50"
            fill="none"
            // A new interval starts full at once (new element), instead of sweeping back
            key={interval.index}
            r={RING_RADIUS}
            stroke={RING_ACCENT[tone]}
            strokeDasharray={RING_LENGTH}
            strokeDashoffset={RING_LENGTH * (1 - ratio)}
            strokeLinecap="round"
            strokeWidth="5"
            // Starts at 12 o'clock (only the circle turns: the box keeps its size in the layout)
            transform="rotate(-90 50 50)"
          />
        )}
      </svg>
      <div className="relative flex flex-col items-center">
        <span
          className={cn(
            "text-6xl font-black leading-none tracking-tight tabular-nums drop-shadow-sm",
            paused && "animate-pulse motion-reduce:animate-none",
          )}
          dir="ltr"
          style={countdownStyle(text)}
        >
          {text}
        </span>
        {subtitle && (
          <span className="mt-2 text-sm font-bold text-white/80" style={{ fontSize: "min(6.5cqmin, 1.05rem)" }}>
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}

/** "Reste 12:30": time left in the whole session, rounded up to the second. */
export function TotalRemaining() {
  const t = useI18n();
  const seconds = useHiitStore(selectTotalRemainingSeconds);
  return <span className="text-sm font-bold text-white/85">{t("hiit.live.total_left", { time: <Ltr>{formatCountdown(seconds * 1000)}</Ltr> })}</span>;
}

// ---------------------------------------------------------------------------------------------------------------
// Plan bar
// ---------------------------------------------------------------------------------------------------------------

/** Segments of the whole plan, one per interval, as wide as its duration (drawn once per plan). */
const PlanSegments = memo(function PlanSegments({ plan }: { plan: CompiledPlan }) {
  // Gaps only while each segment keeps a visible width; a long session becomes a continuous coloured bar
  const gaps = plan.intervals.length <= 64;
  return (
    <div className={cn("flex h-full w-full", gaps && "gap-[2px]")}>
      {plan.intervals.map((interval) => (
        <span className={cn("h-full min-w-0 basis-0", SEGMENT[interval.kind])} key={interval.index} style={{ flexGrow: interval.durationMs }} />
      ))}
    </div>
  );
});

/**
 * The whole session at a glance: the part still to do is dimmed. The coloured segments are decorative (aria-hidden);
 * the progress itself is a progressbar ("Intervalle 5 sur 17").
 */
export function PlanBar({ plan, index, label, valueText }: { plan: CompiledPlan; index: number; label: string; valueText: string }) {
  const permille = useHiitStore(selectPlanPermille);
  const percent = Math.floor(permille / 10);
  return (
    <div
      aria-label={label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={percent}
      aria-valuetext={index >= 0 ? valueText : undefined}
      className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/10"
      role="progressbar"
    >
      <div aria-hidden className="absolute inset-0">
        <PlanSegments plan={plan} />
      </div>
      <div
        aria-hidden
        className="absolute inset-y-0 end-0 bg-slate-950/70 transition-[width] duration-300 ease-linear motion-reduce:transition-none"
        style={{ width: `${(1000 - permille) / 10}%` }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Move and guidance
// ---------------------------------------------------------------------------------------------------------------

const LANDSCAPE_SHORT_ROW = "[@media(orientation:landscape)_and_(max-height:540px)]:flex-row [@media(orientation:landscape)_and_(max-height:540px)]:items-center";
const LANDSCAPE_SHORT_DEMO =
  "[@media(orientation:landscape)_and_(max-height:540px)]:h-16 [@media(orientation:landscape)_and_(max-height:540px)]:w-24 [@media(orientation:landscape)_and_(max-height:540px)]:flex-none";

interface MovePanelProps {
  move: string | null;
  catalog: Record<string, HiitCatalogEntry> | null;
  media: HiitMediaMap | null | undefined;
  /** Small line above the name ("Ensuite"), for the move coming after a rest. */
  eyebrow?: string;
  badge?: string | null;
  /** Getting ready or resting: the demonstration of the coming move is shown large, above its name. */
  large?: boolean;
  /** Opens the move's video (only given while online); without it the demonstration is not a button. */
  onWatch?(videoId: string, name: string): void;
}

/**
 * The move of the interval (or the next one during a rest): the model doing it (animated photos, or its video frame),
 * its name in the page language and one coaching cue. A move with a video gets a play badge: a tap opens the video.
 */
export function MovePanel({ move, catalog, media, eyebrow, badge, large = false, onWatch }: MovePanelProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const name = moveName(t, locale, move, catalog) ?? NO_VALUE;
  const cue = moveCue(t, move);
  const demo = moveDemo(move && media && Object.prototype.hasOwnProperty.call(media, move) ? media[move] : null);
  const watch = demo.videoId && onWatch ? () => onWatch(demo.videoId as string, name) : null;

  const box = cn(
    "relative flex-none overflow-hidden rounded-2xl shadow-lg ring-1 ring-white/25",
    large ? "h-[clamp(5.5rem,22svh,10rem)] w-full" : "h-20 w-28",
    LANDSCAPE_SHORT_DEMO,
  );
  const photos = <MoveDemoPhotos className="h-full w-full" demo={demo} />;
  let visual: ReactNode = null;
  if (watch) {
    visual = (
      <button
        aria-label={String(t("hiit.demo.watch_video", { name }))}
        className={cn(box, "bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white")}
        onClick={watch}
        type="button"
      >
        {photos}
        <PlayBadge className={cn("absolute bottom-1.5 end-1.5", large ? "h-11 w-11" : "h-8 w-8")} />
      </button>
    );
  } else if (demo.frames.length > 0) {
    visual = <MoveDemoPhotos className={box} demo={demo} />;
  }

  return (
    <div className={cn("flex w-full min-w-0 gap-3", large ? "flex-col" : "flex-row items-center", LANDSCAPE_SHORT_ROW)}>
      {visual}
      <div className="min-w-0 flex-1">
        {(eyebrow || badge) && (
          <p className="flex flex-wrap items-center gap-2 text-xs font-black uppercase tracking-widest text-white/70">
            {eyebrow && <span>{eyebrow}</span>}
            {badge && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] tracking-wider text-slate-900">{badge}</span>}
          </p>
        )}
        <p className="line-clamp-2 text-xl font-black leading-tight sm:text-2xl">{name}</p>
        {cue && (
          <p className="mt-0.5 line-clamp-2 text-sm leading-snug text-white/80 [@media(orientation:landscape)_and_(max-height:540px)]:line-clamp-1">
            {cue}
          </p>
        )}
      </div>
    </div>
  );
}

function useGuideSteps(kind: "warmup" | "cooldown"): string[] {
  const t = useI18n();
  return kind === "warmup"
    ? [
        t("hiit.live.guide.warmup_1"),
        t("hiit.live.guide.warmup_2"),
        t("hiit.live.guide.warmup_3"),
        t("hiit.live.guide.warmup_4"),
        t("hiit.live.guide.warmup_5"),
      ]
    : [
        t("hiit.live.guide.cooldown_1"),
        t("hiit.live.guide.cooldown_2"),
        t("hiit.live.guide.cooldown_3"),
        t("hiit.live.guide.cooldown_4"),
        t("hiit.live.guide.cooldown_5"),
      ];
}

/**
 * Warm-up and cool-down: static guidance steps, the current one shown large (the interval is split in equal slices).
 * Nothing is saved for these phases, they only guide.
 */
export function GuidePanel({ kind }: { kind: "warmup" | "cooldown" }) {
  const t = useI18n();
  const steps = useGuideSteps(kind);
  const step = useHiitStore(selectGuideStep(steps.length));
  const title = kind === "warmup" ? t("hiit.live.guide.warmup_title") : t("hiit.live.guide.cooldown_title");
  return (
    <div className="w-full min-w-0">
      <p className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-white/70">
        {title}
        <Ltr className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] text-white">
          {step + 1}/{steps.length}
        </Ltr>
      </p>
      <p className="mt-1 line-clamp-2 text-xl font-black leading-tight">{steps[step]}</p>
      <ol aria-label={title} className="mt-2 flex gap-1.5">
        {steps.map((text, index) => (
          <li
            aria-current={index === step ? "step" : undefined}
            className={cn("h-1.5 flex-1 rounded-full", index < step ? "bg-white/70" : index === step ? "bg-white" : "bg-white/20")}
            key={text}
          >
            <span className="sr-only">{text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Toggles and alerts
// ---------------------------------------------------------------------------------------------------------------

interface CueToggleProps {
  active: boolean;
  icon: LucideIcon;
  offIcon: LucideIcon;
  label: string;
  onClick(): void;
}

/** Sound, voice or vibration on/off (48 px square, aria-pressed). */
export function CueToggle({ active, icon: Icon, offIcon: OffIcon, label, onClick }: CueToggleProps) {
  const Shown = active ? Icon : OffIcon;
  return (
    <button
      aria-label={label}
      aria-pressed={active}
      className={cn(
        "flex h-12 w-12 flex-none items-center justify-center rounded-2xl border transition-colors",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
        active ? "border-white/40 bg-white/15 text-white" : "border-white/15 text-white/45",
      )}
      onClick={onClick}
      title={label}
      type="button"
    >
      <Shown aria-hidden className="h-5 w-5" />
    </button>
  );
}

/**
 * What can make the session less reliable, kept small so the countdown keeps its room: the sound blocked by the browser
 * (a button: a tap turns it back on), then one line of short notes (no sound at all, the screen not kept on, the local
 * save refused). The information panel explains the notes. Nothing shows when everything works.
 */
export function LiveAlerts({ onUnlockAudio, soundWanted }: { onUnlockAudio(): void; soundWanted: boolean }) {
  const t = useI18n();
  const wakeLock = useHiitStore((state) => state.wakeLock);
  const audio = useHiitStore((state) => state.audio);
  const persistFailed = useHiitStore((state) => state.persistFailed);
  const blocked = soundWanted && audio === "blocked";
  const notes: Array<{ key: string; icon: LucideIcon; text: string }> = [];
  if (soundWanted && audio === "unavailable") notes.push({ key: "audio", icon: VolumeX, text: t("hiit.live.alerts.audio_unavailable") });
  if (wakeLock === "unsupported" || wakeLock === "denied") notes.push({ key: "screen", icon: SunDim, text: t("hiit.live.alerts.screen_not_kept") });
  if (persistFailed) notes.push({ key: "persist", icon: Save, text: t("hiit.live.alerts.persist_short") });
  if (!blocked && notes.length === 0) return null;

  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      {blocked && (
        <button
          className={cn(
            "inline-flex min-h-11 max-w-full items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-slate-900 shadow-lg",
            "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
          )}
          onClick={onUnlockAudio}
          type="button"
        >
          <Volume2 aria-hidden className="h-4 w-4 flex-none" />
          <span className="truncate">{t("hiit.live.alerts.audio_blocked")}</span>
        </button>
      )}
      {notes.length > 0 && (
        <p className="flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-xs font-bold text-white/85">
          {notes.map(({ key, icon: Icon, text }) => (
            <span className="inline-flex min-w-0 max-w-full items-center gap-1" key={key}>
              <Icon aria-hidden className="h-3.5 w-3.5 flex-none" />
              <span className="truncate">{text}</span>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

/** A note of LiveAlerts needs the explanation of the information panel (its button gets a dot). */
export function useLiveAttention(): boolean {
  const wakeLock = useHiitStore((state) => state.wakeLock);
  const persistFailed = useHiitStore((state) => state.persistFailed);
  return wakeLock === "unsupported" || wakeLock === "denied" || persistFailed;
}

/** Wording of the screen state for the information panel. */
export function useScreenStateText(): string | null {
  const t = useI18n();
  const wakeLock = useHiitStore((state) => state.wakeLock);
  if (wakeLock === "denied") return t("hiit.live.alerts.screen_denied");
  if (wakeLock === "unsupported") return t("hiit.live.alerts.screen_unsupported");
  return null;
}
