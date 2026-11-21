"use client";

import { useRef, useState } from "react";
import { Play } from "lucide-react";
import { useCurrentLocale } from "locales/client";

import { moveVideoEmbedUrl } from "./move-media";

import type { ReactNode } from "react";
import type { MoveDemo } from "./move-media";

import { cn } from "@/shared/lib/utils";
import { useYouTubeCaptions } from "@/shared/lib/use-youtube-captions";
import { YouTubeCredit } from "@/entities/exercise/ui/youtube-credit";

/**
 * The model doing the move: the dataset's start and end photos alternate like a two-frame animation (the start photo
 * stays still with reduced motion, see globals.css), or the frame of a move that only has a video. The photos are shown
 * whole on white (never cropped at the head or the feet); a video frame fills the box. `fallback` shows when there is no
 * image or it fails to load (offline: images of other origins are never cached).
 */
export function MoveDemoPhotos({ demo, className, fallback = null }: { demo: MoveDemo; className?: string; fallback?: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  const [endFailed, setEndFailed] = useState<string | null>(null);
  const [start, end] = demo.frames;
  if (!start || failed === start) return <>{fallback}</>;
  return (
    <span className={cn("relative block overflow-hidden", demo.animated ? "bg-white" : "bg-black", className)}>
      <img
        alt=""
        className={cn("absolute inset-0 h-full w-full", demo.animated ? "object-contain" : "object-cover")}
        decoding="async"
        onError={() => setFailed(start)}
        referrerPolicy="no-referrer"
        src={start}
      />
      {end && endFailed !== end && (
        <img
          alt=""
          className="exercise-demo-end-frame absolute inset-0 h-full w-full object-contain"
          decoding="async"
          onError={() => setEndFailed(end)}
          referrerPolicy="no-referrer"
          src={end}
        />
      )}
    </span>
  );
}

/** Round play badge drawn over a demonstration that has a video (decorative: the button around it carries the label). */
export function PlayBadge({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("flex items-center justify-center rounded-full bg-amber-500 text-amber-950 shadow-lg ring-2 ring-white/70", className)}
    >
      {/* "Play" points right in every language, Arabic included */}
      <Play className="h-1/2 w-1/2 translate-x-[8%] fill-current" />
    </span>
  );
}

interface MoveVideoProps {
  videoId: string;
  /** Accessible name of the player (the move name). */
  title: string;
  /** Muted during a session (the timer speaks); the subtitles carry the coach's words. */
  muted?: boolean;
  className?: string;
  /** Colours of the link to YouTube, for a player shown on a dark panel. */
  creditClassName?: string;
}

/**
 * The move's video, 16:9 and at least 200 px high like YouTube asks of an embedded player, playing at once (it only
 * mounts after a tap), with subtitles in the page language. Nothing is drawn over the player, and the link to the
 * video on YouTube sits under it.
 */
export function MoveVideo({ videoId, title, muted = false, className, creditClassName }: MoveVideoProps) {
  const locale = useCurrentLocale();
  const frame = useRef<HTMLIFrameElement>(null);
  const src = moveVideoEmbedUrl(videoId, { locale, muted });
  useYouTubeCaptions(frame, { src, locale });
  return (
    <div>
      <div className={cn("relative aspect-video min-h-[200px] w-full overflow-hidden rounded-2xl bg-black", className)}>
        <iframe
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          className="absolute inset-0 h-full w-full"
          ref={frame}
          referrerPolicy="strict-origin-when-cross-origin"
          src={src}
          title={title}
        />
      </div>
      <YouTubeCredit className={cn("mt-1 px-1", creditClassName)} videoId={videoId} />
    </div>
  );
}
