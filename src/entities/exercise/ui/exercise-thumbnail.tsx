"use client";

import { useEffect, useRef, useState } from "react";
import { Dumbbell } from "lucide-react";

import { youtubeThumbnailUrl } from "@/shared/lib/youtube";
import { cn } from "@/shared/lib/utils";

interface ExerciseThumbnailProps {
  /** Demonstration photo of the exercise. */
  imageUrl?: string | null;
  /** Its video: YouTube's preview image stands in for a missing photo. */
  videoUrl?: string | null;
  alt: string;
  /** Size and shape of the box (every list gives all its exercises the same one). */
  className?: string;
  /** The open dataset's photos have white margins: zoomed in to fill the box. */
  zoomPhoto?: boolean;
  /** Shown when the photo and the video's preview image are missing or fail to load (before the SahaFit tile). */
  fallbackImageUrl?: string | null;
}

/**
 * The picture of an exercise, the same box for every exercise of a list: its photo, else the preview image of its
 * video, else a SahaFit tile (gold on dark). A picture that fails to load gives way to the next one.
 */
export function ExerciseThumbnail({ imageUrl, videoUrl, alt, className, zoomPhoto = false, fallbackImageUrl = null }: ExerciseThumbnailProps) {
  const [failed, setFailed] = useState<string[]>([]);
  const sources = [imageUrl, youtubeThumbnailUrl(videoUrl), fallbackImageUrl].filter((source): source is string => Boolean(source));
  const src = sources.find((source) => !failed.includes(source));
  const image = useRef<HTMLImageElement>(null);

  // A picture that failed before the page became interactive (server-rendered) fired its error unheard
  useEffect(() => {
    const node = image.current;
    const broken = node?.complete && node.naturalWidth === 0 && node.currentSrc === new URL(src ?? "", window.location.href).href;
    if (src && broken) setFailed((current) => [...current, src]);
  }, [src]);

  return (
    <div className={cn("relative shrink-0 overflow-hidden bg-[#141210]", className)}>
      {src ? (
        // Plain lazy image: images are not optimised (next.config), GIFs must animate, files may live on any host
        <img
          alt={alt}
          className={cn("h-full w-full object-cover", zoomPhoto && src === imageUrl && "scale-[1.35]")}
          decoding="async"
          key={src}
          loading="lazy"
          onError={() => setFailed((current) => [...current, src])}
          ref={image}
          src={src}
        />
      ) : (
        <div aria-label={alt} className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1c1917] via-[#231b12] to-[#3b2410]" role="img">
          <Dumbbell aria-hidden className="h-1/2 w-1/2 text-amber-400" strokeWidth={1.75} />
        </div>
      )}
    </div>
  );
}
