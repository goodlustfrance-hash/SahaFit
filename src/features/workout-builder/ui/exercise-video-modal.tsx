import { useEffect, useRef, useState } from "react";
import { BarChart3, Maximize2, Minimize2, Play } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";
import { ExerciseAttributeNameEnum, ExerciseAttributeValueEnum } from "@prisma/client";

import { ExerciseDemo } from "./exercise-demo";

import type { ExerciseWithAttributes } from "@/entities/exercise/types/exercise.types";


import { getYouTubeEmbedUrl, youtubeVideoId } from "@/shared/lib/youtube";
import { videoEmbedOf } from "@/shared/lib/video-embed";
import { cn } from "@/shared/lib/utils";
import { useYouTubeCaptions } from "@/shared/lib/use-youtube-captions";
import { getAttributeValueLabel } from "@/shared/lib/attribute-value-translation";
import { StatisticsTimeframe } from "@/shared/constants/statistics";
import { ExerciseCharts } from "@/features/statistics/components/ExerciseStatisticsTab";
import { TimeframeSelector } from "@/features/statistics/components";
import { YouTubeCredit } from "@/entities/exercise/ui/youtube-credit";
import { getExerciseAttributesValueOf } from "@/entities/exercise/shared/muscles";
import { exerciseDescriptionHtml, exerciseIntroductionHtml } from "@/entities/exercise/lib/exercise-i18n";
import { useExerciseInstructions, useExerciseName } from "@/entities/exercise/hooks/use-exercise-i18n";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";


interface ExerciseVideoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exercise: ExerciseWithAttributes;
  defaultTab?: "video" | "statistics";
}

export function ExerciseVideoModal({ open, onOpenChange, exercise, defaultTab = "video" }: ExerciseVideoModalProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [selectedTimeframe, setSelectedTimeframe] = useState<StatisticsTimeframe>("8weeks");
  const playerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const update = () => setFullscreen(Boolean(playerRef.current) && document.fullscreenElement === playerRef.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  // One tap fills the screen with the player (video, YouTube frame or animated photos), turned sideways when the phone
  // allows it; the same button, Escape or the back gesture brings it back into the sheet. Kept beside the YouTube
  // player's own full-screen button: this one also enlarges the captions (useYouTubeCaptions below)
  const toggleFullscreen = () => {
    const element = playerRef.current;
    if (!element) return;
    const orientation = screen.orientation as (ScreenOrientation & { lock?: (orientation: string) => Promise<void> }) | undefined;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
      try {
        orientation?.unlock();
      } catch {
        // Nothing was locked
      }
      return;
    }
    const video = element.querySelector("video") as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (element.requestFullscreen) {
      element
        .requestFullscreen()
        .then(() => orientation?.lock?.("landscape"))
        .catch(() => undefined);
    } else if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen(); // iPhone Safari only supports it on <video>
  };

  useEffect(() => {
    if (open) setActiveTab(defaultTab);
  }, [open, defaultTab]);

  const nameOf = useExerciseName();
  const title = nameOf(exercise);
  const introduction = exerciseIntroductionHtml(exercise, locale);
  const description = exerciseDescriptionHtml(exercise, locale);
  // Spanish, Portuguese, Russian, Chinese, Arabic: translated steps, fetched when the sheet opens
  const instructions = useExerciseInstructions(exercise.nameEn, open);
  const videoUrl = exercise.fullVideoUrl;
  // The player starts muted: subtitles in the user's language carry the coach's explanations
  const youTubeEmbedUrl = getYouTubeEmbedUrl(videoUrl ?? "", { captionLocale: locale });
  // Not YouTube: a video file, or the player of a known video host (Adilo, Vimeo…) in a frame
  const embed = youTubeEmbedUrl ? null : videoEmbedOf(videoUrl);
  // Larger captions, even more so on the full screen, in the member's language (translated by YouTube if needed)
  useYouTubeCaptions(frameRef, { src: open ? youTubeEmbedUrl : null, locale, size: fullscreen ? 2 : 1 });
  // Without a video, fall back to the animated demonstration photos (start and end positions)
  const demoImage = exercise.fullVideoImageUrl;

  const type = getExerciseAttributesValueOf(exercise, ExerciseAttributeNameEnum.TYPE);
  const pMuscles = getExerciseAttributesValueOf(exercise, ExerciseAttributeNameEnum.PRIMARY_MUSCLE);
  const sMuscles = getExerciseAttributesValueOf(exercise, ExerciseAttributeNameEnum.SECONDARY_MUSCLE);
  const equipment = getExerciseAttributesValueOf(exercise, ExerciseAttributeNameEnum.EQUIPMENT);
  const mechanics = getExerciseAttributesValueOf(exercise, ExerciseAttributeNameEnum.MECHANICS_TYPE);

  // Couleurs pour les badges
  const badgeColors: Record<string, string> = {
    TYPE: "bg-violet-100 text-violet-800 dark:bg-violet-900 dark:text-violet-100",
    PRIMARY_MUSCLE: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100",
    SECONDARY_MUSCLE: "bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-100",
    EQUIPMENT: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-100",
    MECHANICS_TYPE: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100",
  };

  const renderBadge = (value: ExerciseAttributeValueEnum, color: string) => {
    return (
      <span className={`px-2 py-0.5 rounded text-xs font-medium ${color}`} key={value}>
        {getAttributeValueLabel(value, t)}
      </span>
    );
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-w-2xl p-0 max-h-[80vh]">
        <DialogHeader className="flex flex-row items-center justify-between px-4 pt-4 pb-2">
          <DialogTitle className="text-lg md:text-xl font-bold flex flex-col gap-2">
            <span className="text-slate-700 dark:text-slate-200 pr-10 text-left">{title}</span>
            <div className="flex flex-wrap gap-2 mt-2">
              {type.map((type) => renderBadge(type, badgeColors.TYPE))}
              {pMuscles.map((pMuscle) => renderBadge(pMuscle, badgeColors.PRIMARY_MUSCLE))}
              {sMuscles.map((sMuscle) => renderBadge(sMuscle, badgeColors.SECONDARY_MUSCLE))}
              {equipment.map((eq) => renderBadge(eq, badgeColors.EQUIPMENT))}
              {mechanics.map((mechanic) => renderBadge(mechanic, badgeColors.MECHANICS_TYPE))}
            </div>
          </DialogTitle>
        </DialogHeader>
        {/* @ts-expect-error Tabs shadcn */}
        <Tabs className="flex-1" onValueChange={setActiveTab} value={activeTab}>
          <TabsList className="grid w-full grid-cols-2 mx-4" style={{ width: "calc(100% - 2rem)" }}>
            <TabsTrigger className="flex items-center gap-2" value="video">
              <Play size={16} />
              {t("statistics.tabs.video")}
            </TabsTrigger>
            <TabsTrigger className="flex items-center gap-2" value="statistics">
              <BarChart3 size={16} />
              {t("statistics.title") || "Statistics"}
            </TabsTrigger>
          </TabsList>

          <TabsContent className="mt-0" value="video">
            {/* Introduction */}
            {introduction && (
              <div
                className="px-6 pt-2 pb-2 text-slate-700 dark:text-slate-200 text-sm md:text-base prose dark:prose-invert max-w-none"
                dangerouslySetInnerHTML={{ __html: introduction }}
              />
            )}

            {/* Vidéo */}
            {youTubeEmbedUrl ? (
              // YouTube's player is shown as YouTube makes it: nothing of ours is drawn over it (its developer policies
              // forbid it), so the full-screen button and the link to the video on YouTube sit in a bar under it, which
              // stays under the player on the full screen. The player's own full-screen button works too.
              <div className={cn("flex w-full flex-col", fullscreen && "bg-black")} ref={playerRef}>
                <div className={cn("flex w-full items-center justify-center bg-black", fullscreen && "min-h-0 flex-1")}>
                  {/* 16:9, never under the 200 px YouTube asks for; on the full screen, as large as the bar leaves room */}
                  <div
                    className={cn(
                      "relative aspect-video w-full",
                      fullscreen ? "max-h-full max-w-[calc((100dvh-3.5rem)*16/9)]" : "min-h-[200px]",
                    )}
                  >
                    <iframe
                      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                      allowFullScreen
                      className="absolute inset-0 h-full w-full border-0"
                      key={youTubeEmbedUrl}
                      ref={frameRef}
                      referrerPolicy="strict-origin-when-cross-origin"
                      src={youTubeEmbedUrl}
                      title={title ?? ""}
                    />
                  </div>
                </div>
                <div
                  className={cn(
                    "flex flex-none items-center justify-between gap-3",
                    fullscreen
                      ? "h-14 pe-[max(0.75rem,env(safe-area-inset-right))] ps-[max(0.75rem,env(safe-area-inset-left))]"
                      : "min-h-12 flex-wrap px-4 py-1",
                  )}
                >
                  <YouTubeCredit
                    className={fullscreen ? "text-amber-300 hover:text-amber-200" : undefined}
                    href={videoUrl ?? undefined}
                    videoId={youtubeVideoId(videoUrl)}
                  />
                  <button
                    className={cn(
                      "flex flex-none items-center gap-1.5 rounded-full font-semibold",
                      fullscreen
                        ? "bg-amber-500 px-4 py-2 text-sm text-amber-950"
                        : "bg-slate-200 px-3 py-1.5 text-xs text-slate-800 hover:bg-amber-500 hover:text-amber-950 dark:bg-slate-700 dark:text-slate-100",
                    )}
                    onClick={toggleFullscreen}
                    type="button"
                  >
                    {fullscreen ? <Minimize2 aria-hidden className="h-5 w-5" /> : <Maximize2 aria-hidden className="h-4 w-4" />}
                    {fullscreen ? t("video_player.exit_fullscreen") : t("video_player.fullscreen")}
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative flex w-full aspect-video items-center justify-center bg-black" ref={playerRef}>
                <div className={cn("relative flex w-full items-center justify-center", fullscreen ? "aspect-video max-h-full max-w-[calc(100dvh*16/9)]" : "h-full")}>
                  {videoUrl ? (
                    embed?.kind === "frame" ? (
                      <iframe
                        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full border-0"
                        key={embed.src}
                        referrerPolicy="strict-origin-when-cross-origin"
                        src={embed.src}
                        title={title ?? ""}
                      />
                    ) : (
                      <video autoPlay className="w-full h-full object-contain bg-black" controls poster="" src={videoUrl} />
                    )
                  ) : demoImage ? (
                    <ExerciseDemo alt={title ?? ""} imageUrl={demoImage} />
                  ) : (
                    <div className="text-white text-center p-8">{t("workout_builder.exercise.no_video_available")}</div>
                  )}
                </div>
                {(videoUrl || demoImage) && (
                  <button
                    aria-label={fullscreen ? t("video_player.exit_fullscreen") : t("video_player.fullscreen")}
                    className={cn(
                      "absolute z-10 flex items-center gap-1.5 rounded-full font-semibold backdrop-blur",
                      fullscreen
                        ? "end-[max(0.75rem,env(safe-area-inset-right))] top-[max(0.75rem,env(safe-area-inset-top))] bg-amber-500 px-4 py-2.5 text-sm text-amber-950 shadow-lg ring-2 ring-black/40"
                        : "end-2 top-2 bg-black/60 px-3 py-1.5 text-xs text-white hover:bg-amber-500 hover:text-amber-950",
                    )}
                    onClick={toggleFullscreen}
                    type="button"
                  >
                    {fullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-4 w-4" />}
                    {fullscreen ? t("video_player.exit_fullscreen") : t("video_player.fullscreen")}
                  </button>
                )}
              </div>
            )}

            {/* Instructions (description) */}
            {instructions.status === "ready" ? (
              <div className="px-6 pt-4 pb-6 text-slate-700 dark:text-slate-200 text-sm md:text-base prose dark:prose-invert max-w-none border-t border-slate-200 dark:border-slate-800 mt-2">
                {instructions.steps.map((step, index) => (
                  <p key={index}>{step}</p>
                ))}
              </div>
            ) : instructions.status === "loading" ? (
              <div aria-busy className="space-y-3 px-6 pt-5 pb-6 border-t border-slate-200 dark:border-slate-800 mt-2">
                {[92, 100, 78, 86].map((width) => (
                  <div className="h-3.5 animate-pulse rounded bg-slate-200 dark:bg-slate-700" key={width} style={{ width: `${width}%` }} />
                ))}
              </div>
            ) : (
              description && (
                <div
                  className="px-6 pt-4 pb-6 text-slate-700 dark:text-slate-200 text-sm md:text-base prose dark:prose-invert max-w-none border-t border-slate-200 dark:border-slate-800 mt-2"
                  dangerouslySetInnerHTML={{ __html: description }}
                />
              )
            )}
          </TabsContent>

          <TabsContent className="mt-0" value="statistics">
            <div className="space-y-5 px-3 md:px-6 pt-4 pb-6">
              {/* Header — title + timeframe aligned */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center shrink-0">
                    <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  </div>
                  <h3 className="text-base md:text-lg font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {t("statistics.performance_over_time")}
                  </h3>
                </div>
                <TimeframeSelector className="shrink-0" onSelect={setSelectedTimeframe} selected={selectedTimeframe} />
              </div>

              {/* Charts in card */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700/50 bg-white dark:bg-slate-800/30 p-3 md:p-4">
                <ExerciseCharts exerciseId={exercise.id} timeframe={selectedTimeframe} />
              </div>

            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
