"use client";

import { useState } from "react";
import { Captions, Dumbbell, Play } from "lucide-react";
import { useI18n } from "locales/client";

import { secondaryButtonClass } from "./styles";
import { moveDemo } from "./move-media";
import { MoveDemoPhotos, MoveVideo, PlayBadge } from "./move-demo";
import { useHiitMoveMedia, useMoveText } from "./hiit-media-context";

import { cn } from "@/shared/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

interface MoveDemoDialogProps {
  moveKey: string;
  open: boolean;
  onOpenChange(open: boolean): void;
}

/**
 * "How to do it" of a move: the dataset model's photos animated large, then the move's video after a tap (sound on,
 * subtitles in the page language); the video alone for a move without photos. The coaching cue sits under the name.
 */
export function MoveDemoDialog({ moveKey, open, onOpenChange }: MoveDemoDialogProps) {
  const t = useI18n();
  const moveText = useMoveText();
  const media = useHiitMoveMedia(moveKey);
  const text = moveText(moveKey, media?.nameFr);
  const demo = moveDemo(media);
  const [playing, setPlaying] = useState(false);

  const changeOpen = (next: boolean) => {
    // The player stops with the dialog (unmounted), and the next opening starts on the photos again
    if (!next) setPlaying(false);
    onOpenChange(next);
  };

  let video = null;
  if (demo.videoId) {
    if (playing) video = <MoveVideo title={text.name} videoId={demo.videoId} />;
    else if (demo.animated) {
      video = (
        <button className={cn(secondaryButtonClass, "w-full")} onClick={() => setPlaying(true)} type="button">
          <Play aria-hidden className="h-5 w-5 fill-current text-amber-500" />
          {t("hiit.demo.video_button")}
        </button>
      );
    } else {
      video = (
        <button
          aria-label={String(t("hiit.demo.watch_video", { name: text.name }))}
          className="group relative block aspect-video min-h-[200px] w-full overflow-hidden rounded-2xl bg-black focus-visible:outline focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-amber-500"
          onClick={() => setPlaying(true)}
          type="button"
        >
          <MoveDemoPhotos className="absolute inset-0" demo={demo} />
          <span className="absolute inset-0 bg-black/15 transition-colors group-hover:bg-black/30" />
          <PlayBadge className="absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 transition-transform group-hover:scale-105" />
        </button>
      );
    }
  }

  return (
    <Dialog onOpenChange={changeOpen} open={open}>
      <DialogContent
        className="w-[94%] max-w-lg gap-3 rounded-3xl p-4 sm:rounded-3xl sm:p-5"
        // Without a cue there is no description to point to (Radix links its Description by default)
        {...(text.cue ? {} : { "aria-describedby": undefined })}
      >
        <div className="pe-8">
          <DialogTitle className="text-xl font-black leading-tight">{text.name}</DialogTitle>
          {text.cue && <DialogDescription className="mt-1.5 leading-snug text-slate-600 dark:text-slate-300">{text.cue}</DialogDescription>}
        </div>

        {demo.animated && (
          <figure>
            <MoveDemoPhotos
              className="aspect-[3/2] w-full rounded-2xl ring-1 ring-slate-200 dark:ring-slate-700"
              demo={demo}
              fallback={<NoDemo />}
            />
            <figcaption className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{t("hiit.demo.photos_hint")}</figcaption>
          </figure>
        )}

        {video}
        {demo.videoId && (
          <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Captions aria-hidden className="h-4 w-4 flex-none" />
            {t("hiit.videos.subtitled")}
          </p>
        )}

        {!demo.animated && !demo.videoId && <NoDemo />}
      </DialogContent>
    </Dialog>
  );
}

function NoDemo() {
  const t = useI18n();
  return (
    <p className="flex items-center gap-2 rounded-2xl bg-slate-100 p-4 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      <Dumbbell aria-hidden className="h-5 w-5 flex-none text-slate-400" />
      {t("hiit.demo.none")}
    </p>
  );
}

interface MoveDemoButtonProps {
  moveKey: string;
  /** Visible name of the move, for the button's label ("See how to do it: Burpees"). */
  name: string;
  className?: string;
  /** Animates the model's photos in the button itself (a showcase); a list keeps them still. */
  animated?: boolean;
}

/** A move's picture as a button: a tap opens its demonstration. A play badge says there is more to see. */
export function MoveDemoButton({ moveKey, name, className, animated = false }: MoveDemoButtonProps) {
  const t = useI18n();
  const media = useHiitMoveMedia(moveKey);
  const [open, setOpen] = useState(false);
  const demo = moveDemo(media);
  const shown = animated ? demo : { ...demo, frames: demo.frames.slice(0, 1) };

  return (
    <>
      <button
        aria-label={String(t("hiit.demo.open", { name }))}
        className={cn(
          "relative flex flex-none items-center justify-center overflow-hidden rounded-xl bg-slate-100 transition hover:ring-2 hover:ring-amber-400 dark:bg-slate-700",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500",
          className,
        )}
        onClick={() => setOpen(true)}
        type="button"
      >
        <MoveDemoPhotos className="absolute inset-0" demo={shown} fallback={<Dumbbell aria-hidden className="h-5 w-5 text-slate-400" />} />
        <PlayBadge className="absolute bottom-1 end-1 h-6 w-6" />
      </button>
      <MoveDemoDialog moveKey={moveKey} onOpenChange={setOpen} open={open} />
    </>
  );
}
