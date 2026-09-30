"use client";

import { useEffect, useRef, type RefObject } from "react";

import { captionTrackFor, youtubeCaptionLanguage, type YouTubeCaptionTrack } from "./youtube";

/**
 * Captions of an embedded YouTube player (an iframe whose address has enablejsapi=1): larger than YouTube's default, and
 * in the member's language, translated automatically by YouTube when the video has no track in it. Uses YouTube's
 * IFrame API, loaded once; when it cannot load, the player keeps the captions its address asks for (cc_lang_pref).
 */

interface YouTubePlayer {
  loadModule(module: string): void;
  getOption(module: string, option: string): unknown;
  setOption(module: string, option: string, value: unknown): void;
}

interface YouTubeApi {
  Player: new (
    element: HTMLIFrameElement,
    options: { host?: string; events: Record<string, (event: { target: YouTubePlayer }) => void> },
  ) => YouTubePlayer;
}

type YouTubeWindow = Window & { YT?: Partial<YouTubeApi>; onYouTubeIframeAPIReady?: () => void };

let api: Promise<YouTubeApi> | null = null;

function loadYouTubeApi(): Promise<YouTubeApi> {
  const page = window as YouTubeWindow;
  if (page.YT?.Player) return Promise.resolve(page.YT as YouTubeApi);
  api ??= new Promise<YouTubeApi>((resolve, reject) => {
    const previous = page.onYouTubeIframeAPIReady;
    page.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (page.YT?.Player) resolve(page.YT as YouTubeApi);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      api = null;
      script.remove();
      reject(new Error("YouTube IFrame API unavailable"));
    };
    document.head.append(script);
  });
  return api;
}

/** YouTube's caption sizes: 0 is its default, 1 is 150 %, 2 is 200 %. */
export type CaptionSize = 0 | 1 | 2;

export function useYouTubeCaptions(
  frame: RefObject<HTMLIFrameElement | null>,
  options: { src: string | null; locale: string | null | undefined; size?: CaptionSize },
) {
  const { src, locale, size = 1 } = options;
  const player = useRef<YouTubePlayer | null>(null);
  const sizeRef = useRef(size);

  useEffect(() => {
    sizeRef.current = size;
    try {
      player.current?.setOption("captions", "fontSize", size);
    } catch {
      // The player is gone or changed its options: its own size stays
    }
  }, [size]);

  useEffect(() => {
    const iframe = frame.current;
    if (!iframe || !src || !locale) return;
    let cancelled = false;
    let trackChosen = false;
    const language = youtubeCaptionLanguage(locale);

    // Called when the player is ready and each time a module loads (captions load once the video plays)
    const apply = (target: YouTubePlayer) => {
      if (cancelled) return;
      try {
        target.setOption("captions", "fontSize", sizeRef.current);
        if (trackChosen) return;
        const tracks = target.getOption("captions", "tracklist");
        if (!Array.isArray(tracks) || tracks.length === 0) return;
        trackChosen = true;
        const languages = target.getOption("captions", "translationLanguages");
        const track = captionTrackFor(tracks as YouTubeCaptionTrack[], language, Array.isArray(languages) ? languages : []);
        if (track) target.setOption("captions", "track", track);
      } catch {
        // YouTube changed its player options: the captions of the address stay
      }
    };

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        new YT.Player(iframe, {
          host: new URL(src).origin,
          events: {
            onReady: ({ target }) => {
              player.current = target;
              try {
                target.loadModule("captions");
              } catch {
                // Loaded with the video instead
              }
              apply(target);
            },
            onApiChange: ({ target }) => apply(target),
          },
        });
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      player.current = null;
    };
  }, [frame, src, locale]);
}
