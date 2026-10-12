"use client";

import { createPortal } from "react-dom";
import { useEffect, useId, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { interruptionView } from "./interruption-view";
import { HoldButton } from "./hold-button";
import { BURN_IN_SHIFT_MS, UNLOCK_HINT_MS, UNLOCK_HOLD_MS, burnInOffset } from "./black-screen-model";
import { shownRunDistance } from "../format-ui";
import { distanceParts, formatDuration, formatPace, NO_VALUE } from "../../model/format";

import type { KeyboardEvent, PointerEvent } from "react";
import type { RunTrackerSnapshot } from "../../service/run-tracker";
import type { RunSummary } from "../../model/types";
import type { LiveTimes } from "./live-clock";

import { cn } from "@/shared/lib/utils";

interface BlackScreenProps {
  snapshot: RunTrackerSnapshot;
  summary: RunSummary;
  times: LiveTimes;
  onUnlock(): void;
  /** The end of any touch on the screen: a user activation, so the full screen can be asked for again. */
  onTouch(): void;
}

/**
 * "Écran noir": the running screen of a phone kept on in a pocket or a hand, for the browser, whose GPS stops when the
 * screen goes off. A pure black layer above everything (bottom navigation and dialogs included) leaves only the time,
 * the distance and the current pace in large dim digits: an OLED screen spends almost nothing on black pixels. Every
 * touch lands on it and does nothing; the first one shows how to leave: hold the lock control UNLOCK_HOLD_MS. The page
 * stays visible, so the GPS, the wake lock and the spoken cues keep working. The digits move a few pixels every minute
 * against burn-in (without animation with prefers-reduced-motion). For assistive technologies it is a modal dialog: the
 * rest of the page is inert, the focus stays on the lock control, and the entry is announced.
 */
export function BlackScreen({ snapshot, summary, times, onUnlock, onTouch }: BlackScreenProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const titleId = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [hint, setHint] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const hintTimer = useRef<number | null>(null);
  const treadmill = snapshot.config?.mode === "treadmill";
  const paused = snapshot.phase === "paused";

  // Against burn-in: a new place for the digits every minute
  useEffect(() => {
    const id = window.setInterval(() => setOffset(burnInOffset()), BURN_IN_SHIFT_MS);
    return () => window.clearInterval(id);
  }, []);

  // Modal for assistive technologies: the page behind is inert and the focus goes to the lock control (and back after)
  useEffect(() => {
    const overlay = root.current;
    if (!overlay) return;
    const others = Array.from(document.body.children).filter(
      (element): element is HTMLElement => element instanceof HTMLElement && element !== overlay && !element.hasAttribute("inert"),
    );
    for (const element of others) element.setAttribute("inert", "");
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    overlay.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    return () => {
      for (const element of others) element.removeAttribute("inert");
      previous?.focus({ preventScroll: true });
    };
  }, []);

  // Said by screen readers; set after the mount, since a live region only speaks a change
  useEffect(() => {
    const id = window.setTimeout(() => setAnnouncement(t("running.black_screen.entered")), 100);
    return () => window.clearTimeout(id);
  }, [t]);

  useEffect(
    () => () => {
      if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    },
    [],
  );

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // Nothing behind is reached, no text selection, no focus change
    if (!(event.target instanceof Element && event.target.closest("button"))) event.preventDefault();
    setHint(true);
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(false), UNLOCK_HINT_MS);
  };

  // The lock control is the only focusable element: Tab never leaves it
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    event.preventDefault();
    root.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  };

  const shown = shownRunDistance(summary, snapshot.config?.mode);
  const distance = distanceParts(shown.meters, locale);
  const pace = treadmill ? formatPace(summary.avgPaceSecPerKm) : formatPace(summary.currentPaceSecPerKm);
  const interruption = snapshot.interruption ? interruptionView(snapshot.interruption) : null;
  // Without the wake lock the screen goes off after the phone's delay, and a browser's GPS with it
  const screenAtRisk = snapshot.wakeLock !== "active";

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      aria-labelledby={titleId}
      aria-modal="true"
      className="fixed inset-0 z-[10000] flex select-none flex-col overflow-hidden overscroll-none bg-[#000] px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-white [-webkit-touch-callout:none] [touch-action:none]"
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      // A touch activates the page when it ends (pointerup), not when it starts
      onPointerUp={onTouch}
      ref={root}
      role="dialog"
    >
      <h2 className="sr-only" id={titleId}>
        {t("running.black_screen.title")}
      </h2>
      <p aria-live="polite" className="sr-only" role="status">
        {announcement}
      </p>

      <div
        className="flex flex-1 flex-col items-center justify-center gap-8 motion-safe:transition-transform motion-safe:duration-[2000ms]"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      >
        {(paused || interruption || screenAtRisk) && (
          <div className="space-y-1 text-center text-sm font-semibold">
            {paused && (
              <p className="uppercase tracking-[0.2em] text-amber-300/50">
                {summary.pauseKind === "auto" ? t("running.live.auto_paused") : t("running.live.paused")}
              </p>
            )}
            {interruption && (
              <p className="text-rose-300/60">{t("running.black_screen.interrupted", { duration: formatDuration(interruption.durationMs) })}</p>
            )}
            {screenAtRisk && <p className="text-rose-300/60">{t("running.live.screen_not_kept")}</p>}
          </div>
        )}

        <div className={cn("text-center", paused && "opacity-60")}>
          <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-white/30">{t("running.metrics.duration")}</p>
          <p className="font-mono text-7xl font-black leading-none tabular-nums text-amber-400/60" dir="ltr">
            {formatDuration(times.activeMs)}
          </p>
        </div>

        <div className={cn("text-center", paused && "opacity-60")}>
          <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-white/30">{t("running.metrics.distance")}</p>
          <p className="flex items-baseline justify-center gap-2 text-amber-400/60" dir="ltr">
            <span className="font-mono text-6xl font-black leading-none tabular-nums">{distance ? distance.value : NO_VALUE}</span>
            {distance && <span className="text-2xl font-bold opacity-70">{distance.unit}</span>}
          </p>
        </div>

        <div className={cn("text-center", paused && "opacity-60")}>
          <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-white/30">
            {treadmill ? t("running.metrics.avg_pace") : t("running.metrics.current_pace")}
          </p>
          <p className="font-mono text-4xl font-black tabular-nums text-amber-400/50" dir="ltr">
            {pace}
            {pace !== NO_VALUE && <span className="ms-1 text-base font-bold opacity-70">/km</span>}
          </p>
        </div>
      </div>

      <div className="flex flex-col items-center gap-3">
        <p
          aria-live="polite"
          className={cn("min-h-6 text-center text-base font-bold text-amber-300 transition-opacity", hint ? "opacity-90" : "opacity-0")}
        >
          {hint ? t("running.black_screen.hint") : ""}
        </p>
        <HoldButton
          className={cn(
            "min-h-16 w-full max-w-xs rounded-full border px-6 font-bold transition-colors",
            hint ? "border-amber-400/70 text-amber-200" : "border-amber-500/25 text-amber-300/50",
          )}
          fillClassName="bg-amber-500/30"
          holdMs={UNLOCK_HOLD_MS}
          label={t("running.black_screen.unlock_hold")}
          onConfirm={onUnlock}
        >
          <Lock aria-hidden className="h-5 w-5" />
          <span className="flex flex-col items-start leading-tight">
            <span>{t("running.black_screen.unlock")}</span>
            <span className="text-[11px] font-semibold opacity-80">{t("running.controls.hold")}</span>
          </span>
        </HoldButton>
      </div>
    </div>,
    document.body,
  );
}
