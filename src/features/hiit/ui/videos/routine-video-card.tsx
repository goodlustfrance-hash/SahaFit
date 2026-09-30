"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Captions, ExternalLink, Play } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { needsCaptions, routineEmbedUrl, routineThumbnailUrl, routineWatchUrl } from "../../model/video-routines";
import { useActiveVideo } from "./active-video";

import type { VideoRoutine } from "../../model/video-routines";

import { cn } from "@/shared/lib/utils";
import { useYouTubeCaptions } from "@/shared/lib/use-youtube-captions";
import { useAccess } from "@/features/billing/ui/use-access";
import { PremiumBadge, PremiumDialog } from "@/features/billing/ui/premium-lock";

const badgeClass = "rounded-full px-2.5 py-0.5 text-xs font-semibold";

/**
 * One follow-along session: its YouTube thumbnail with a play button, then the player after the tap. Nothing is loaded
 * from YouTube but the thumbnail before the tap (the player itself uses the privacy-enhanced domain). Starting another
 * session stops this one (ActiveVideoProvider); the keyboard focus follows the tap into the player. The beginner
 * sessions are free, the others are Premium: a tap on a locked one shows the offer instead of the player.
 */
export function RoutineVideoCard({ routine }: { routine: VideoRoutine }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [playing, play] = useActiveVideo(routine.videoId);
  // A coach speaking another language than the page: the player starts with subtitles in the page language
  const captions = needsCaptions(routine, locale);
  const frame = useRef<HTMLIFrameElement>(null);
  const src = routineEmbedUrl(routine.videoId, captions ? locale : undefined);
  useYouTubeCaptions(frame, { src: playing ? src : null, locale: captions ? locale : null });
  const { premium } = useAccess();
  const locked = !premium && routine.level !== "beginner";
  const [paywall, setPaywall] = useState(false);

  useEffect(() => {
    if (playing) frame.current?.focus();
  }, [playing]);

  const language =
    routine.language === "fr"
      ? t("hiit.videos.language_fr")
      : routine.language === "en"
        ? t("hiit.videos.language_en")
        : t("hiit.videos.language_none");

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/60">
      <div className="relative aspect-video bg-black">
        {playing ? (
          <iframe
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="absolute inset-0 h-full w-full"
            ref={frame}
            referrerPolicy="strict-origin-when-cross-origin"
            src={src}
            title={routine.title}
          />
        ) : (
          <button
            aria-label={t("hiit.videos.play", { title: routine.title })}
            className="group absolute inset-0 focus-visible:outline focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-amber-500"
            onClick={locked ? () => setPaywall(true) : play}
            type="button"
          >
            <Image alt="" className="object-cover" fill sizes="(max-width: 640px) 100vw, 336px" src={routineThumbnailUrl(routine.videoId)} />
            <span className="absolute inset-0 bg-black/15 transition-colors group-hover:bg-black/30" />
            <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-amber-500 text-amber-950 shadow-lg transition-transform group-hover:scale-105">
              {/* "Play" points right in every language, Arabic included (a mirrored triangle reads as "back") */}
              <Play aria-hidden className="h-7 w-7 translate-x-0.5 fill-current" />
            </span>
            <span className="absolute bottom-2 end-2 rounded-full bg-black/75 px-2 py-0.5 text-xs font-bold text-white">
              {t("hiit.units.minutes", { n: routine.minutes })}
            </span>
            {locked && <PremiumBadge className="absolute start-2 top-2" />}
          </button>
        )}
      </div>
      <div className="space-y-2 p-4">
        <h3 className="font-bold leading-snug text-slate-900 dark:text-white" dir="auto">
          {routine.title}
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t("hiit.videos.by_channel", { channel: routine.channel })}</p>
        <ul className="flex flex-wrap gap-1.5">
          <li className={cn(badgeClass, "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100")}>
            {routine.level === "beginner" ? t("hiit.level.beginner") : t("hiit.level.intermediate")}
          </li>
          <li className={cn(badgeClass, "bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-100")}>{language}</li>
          {captions && (
            <li className={cn(badgeClass, "inline-flex items-center gap-1 bg-violet-100 text-violet-900 dark:bg-violet-500/20 dark:text-violet-100")}>
              <Captions aria-hidden className="h-3.5 w-3.5" />
              {t("hiit.videos.subtitled")}
            </li>
          )}
          {routine.noJumps && (
            <li className={cn(badgeClass, "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100")}>
              {t("hiit.videos.no_jumps")}
            </li>
          )}
        </ul>
        {!locked && (
          <a
            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-amber-700 !no-underline hover:text-amber-600 dark:text-amber-300"
            href={routineWatchUrl(routine.videoId)}
            rel="noopener noreferrer"
            target="_blank"
          >
            {t("hiit.videos.open_youtube")}
            <ExternalLink aria-hidden className="h-4 w-4" />
          </a>
        )}
      </div>
      <PremiumDialog feature="videos" onOpenChange={setPaywall} open={paywall} />
    </article>
  );
}
