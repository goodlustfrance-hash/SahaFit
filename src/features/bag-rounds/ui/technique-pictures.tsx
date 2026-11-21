"use client";

import { useRef, useState } from "react";
import { Captions, Play } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { TECHNIQUES } from "../model/techniques";
import { techniqueName, techniqueTip } from "../model/technique-texts";
import { FighterFigure, FighterStill, LEAD_COLOR, REAR_COLOR } from "./fighter-figure";

import type { TechniqueSide } from "../model/techniques";
import type { Token } from "../model/combos";

import { youtubePlayerUrl } from "@/shared/lib/youtube";
import { cn } from "@/shared/lib/utils";
import { useYouTubeCaptions } from "@/shared/lib/use-youtube-captions";
import { YouTubeCredit } from "@/entities/exercise/ui/youtube-credit";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** Colour dot of a technique's side (blue lead, red rear, amber for the whole body). */
export function SideDot({ side, className }: { side: TechniqueSide; className?: string }) {
  const color = side === "lead" ? LEAD_COLOR : side === "rear" ? REAR_COLOR : "#f59e0b";
  return <span aria-hidden className={cn("inline-block h-2.5 w-2.5 flex-none rounded-full ring-2 ring-white", className)} style={{ backgroundColor: color }} />;
}

interface TechniqueDialogProps {
  token: Token | null;
  videoIds: Partial<Record<Token, string>>;
  /** During a round the video starts muted (the voice keeps calling combos). */
  inRound?: boolean;
  onClose(): void;
}

/**
 * One technique: the fighter throwing it in a loop, its side, a one-line cue, and its video (after a tap: sound on, or
 * muted during a round, subtitles in the page language).
 */
export function TechniqueDialog({ token, videoIds, inRound = false, onClose }: TechniqueDialogProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [playing, setPlaying] = useState(false);
  const technique = token ? TECHNIQUES[token] : null;
  const name = token ? techniqueName(token, locale) : "";
  const videoId = token ? (videoIds[token] ?? null) : null;
  const frame = useRef<HTMLIFrameElement>(null);
  const videoSrc = videoId && playing ? youtubePlayerUrl(videoId, { locale, muted: inRound }) : null;
  useYouTubeCaptions(frame, { src: videoSrc, locale });
  const sideText =
    technique?.side === "lead" ? t("bag_rounds.side_lead") : technique?.side === "rear" ? t("bag_rounds.side_rear") : t("bag_rounds.side_both");

  const close = (open: boolean) => {
    if (open) return;
    setPlaying(false);
    onClose();
  };

  return (
    <Dialog onOpenChange={close} open={token !== null}>
      <DialogContent className="w-[94%] max-w-lg gap-3 rounded-3xl p-4 sm:rounded-3xl sm:p-5">
        {token && technique && (
          <>
            <div className="flex items-center gap-3 pe-8">
              <span className="flex h-12 min-w-12 items-center justify-center rounded-2xl bg-amber-500 px-2 text-2xl font-black text-amber-950">
                {token}
              </span>
              <div className="min-w-0">
                <DialogTitle className="text-xl font-black leading-tight">{name}</DialogTitle>
                <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <SideDot side={technique.side} />
                  {sideText}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-b from-[#b45309] to-[#f59e0b] p-2">
              <FighterFigure className="mx-auto h-60 w-60 text-white" code={token} label={String(t("bag_rounds.demo_label", { combo: name }))} />
            </div>
            <DialogDescription className="leading-snug text-slate-700 dark:text-slate-200">
              {techniqueTip(token, locale)}
            </DialogDescription>

            {videoId &&
              (playing ? (
                <div className="relative aspect-video min-h-[200px] w-full overflow-hidden rounded-2xl bg-black">
                  <iframe
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    className="absolute inset-0 h-full w-full"
                    ref={frame}
                    referrerPolicy="strict-origin-when-cross-origin"
                    src={videoSrc ?? undefined}
                    title={name}
                  />
                </div>
              ) : (
                <button
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 font-semibold text-slate-800 transition hover:border-amber-400 dark:border-slate-600 dark:text-slate-100"
                  onClick={() => setPlaying(true)}
                  type="button"
                >
                  <Play aria-hidden className="h-5 w-5 fill-current text-amber-500" />
                  {t("bag_rounds.watch_video")}
                </button>
              ))}
            {videoId && (
              <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Captions aria-hidden className="h-4 w-4 flex-none" />
                {t("hiit.videos.subtitled")}
                {inRound && <> · {t("bag_rounds.video_in_round")}</>}
              </p>
            )}
            {/* The video's page on YouTube, where its author's channel is */}
            {videoId && <YouTubeCredit className="-mt-2" videoId={videoId} />}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Every technique of the chosen discipline and level, as pictures: a tap opens it in motion and on video. */
export function TechniqueGrid({ tokens, onOpen }: { tokens: Token[]; onOpen(token: Token): void }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
      <p className="mb-1 text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t("bag_rounds.techniques_title")}</p>
      <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">{t("bag_rounds.techniques_hint")}</p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {tokens.map((token) => {
          const name = techniqueName(token, locale);
          return (
            <li key={token}>
              <button
                aria-label={String(t("bag_rounds.show_technique", { name }))}
                className="flex w-full flex-col items-center rounded-2xl bg-gradient-to-b from-[#b45309] to-[#f59e0b] px-1 pb-2 pt-1 text-white transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
                onClick={() => onOpen(token)}
                type="button"
              >
                <FighterStill className="h-24 w-full" token={token} />
                <span className="mt-1 flex items-center gap-1.5 text-lg font-black leading-none">
                  <SideDot side={TECHNIQUES[token].side} />
                  {token}
                </span>
                <span className="mt-0.5 line-clamp-2 text-center text-[11px] font-semibold leading-tight">{name}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t("bag_rounds.colors_legend")}</p>
    </div>
  );
}
