"use client";

import { ExternalLink } from "lucide-react";
import { useI18n } from "locales/client";

import { youtubeWatchUrl } from "@/shared/lib/youtube";
import { cn } from "@/shared/lib/utils";

interface YouTubeCreditProps {
  /** Id of the embedded video; `href` instead for what has no single video (a playlist). */
  videoId?: string | null;
  href?: string;
  className?: string;
}

/**
 * Credit shown with every embedded YouTube player: a link to the video's own page on YouTube, where its author's
 * channel is (the channel names are not stored with the exercise videos). A plain link to another site, like the other
 * ones of the site: the apps hand it to the phone's browser or to the YouTube app, and the page stays where it was.
 */
export function YouTubeCredit({ videoId, href, className }: YouTubeCreditProps) {
  const t = useI18n();
  const address = videoId ? youtubeWatchUrl(videoId) : href;
  if (!address) return null;
  return (
    <a
      className={cn(
        "inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-amber-700 !no-underline hover:text-amber-600 dark:text-amber-300",
        className,
      )}
      href={address}
      rel="noopener noreferrer"
      target="_blank"
    >
      {t("hiit.videos.open_youtube")}
      <ExternalLink aria-hidden className="h-4 w-4 flex-none" />
    </a>
  );
}
