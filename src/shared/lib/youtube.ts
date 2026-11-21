// src/shared/lib/get-youtube-embed-url.ts

interface YouTubeEmbedOptions {
  autoplay?: boolean;
  /** Shows the captions in this app locale (auto-translated by YouTube when the video has none in it). */
  captionLocale?: string;
  // Add other embed options if needed (e.g., controls, loop, start)
  // controls?: boolean;
  // loop?: boolean;
  // start?: number; // Start time in seconds
}

/**
 * Converts various YouTube URL formats into a standard embeddable URL.
 * Handles regular videos, shorts, youtu.be links, and playlists.
 * Returns null if the URL is invalid or the ID cannot be extracted.
 *
 * @param url The original YouTube URL string.
 * @param options Optional configuration for the embed (e.g., autoplay).
 * @returns The embeddable YouTube URL string or null.
 */
export function getYouTubeEmbedUrl(url: string, options: YouTubeEmbedOptions = {}): string | null {
  if (!url) {
    return null;
  }

  let videoId: string | null = null;
  let playlistId: string | null = null;

  try {
    const urlObject = new URL(url);
    const hostname = urlObject.hostname;
    const pathname = urlObject.pathname;
    const searchParams = urlObject.searchParams;

    // 1. Check for standard video URLs (youtube.com/watch?v=...)
    if (hostname.includes("youtube.com") && pathname === "/watch") {
      videoId = searchParams.get("v");
      // Check if it's also part of a playlist
      if (searchParams.get("list")) {
        playlistId = searchParams.get("list");
      }
    }
    // 2. Check for short URLs (youtu.be/...)
    else if (hostname === "youtu.be") {
      videoId = pathname.substring(1); // Remove leading '/'
    }
    // 3. Check for embed URLs (/embed/...)
    else if (hostname.includes("youtube.com") && pathname.startsWith("/embed/")) {
      videoId = pathname.substring("/embed/".length);
    }
    // 4. Check for shorts URLs (/shorts/...)
    else if (hostname.includes("youtube.com") && pathname.startsWith("/shorts/")) {
      videoId = pathname.substring("/shorts/".length);
    }
    // 5. Check for playlist URLs (youtube.com/playlist?list=...)
    else if (hostname.includes("youtube.com") && pathname === "/playlist") {
      playlistId = searchParams.get("list");
    }
    // Note: Channel URLs (/channel/..., /c/..., /@handle) are not directly embeddable in the same way.
    // You usually embed a specific video or playlist from a channel.
  } catch (error) {
    // If URL parsing fails, maybe it's just an ID/handle? We don't handle that here for embeds.
    console.warn("Could not parse as URL for embed:", url, error);
    // For embeds, we need a video or playlist ID extracted from a valid URL structure.
    return null;
  }

  // --- Construct Embed URL ---

  const baseEmbedUrl = "https://www.youtube-nocookie.com/embed/";
  const queryParams = new URLSearchParams();

  if (options.autoplay) {
    queryParams.set("autoplay", "1");
  }

  // YouTube's standard player, as its developer policies ask of an embedded player: nothing here hides its logo, the
  // video's title and link to YouTube, or a control (full screen and the keyboard stay on)
  queryParams.set("rel", "0"); // at the end, suggestions from the video's own channel
  queryParams.set("mute", "1"); // starts muted: the subtitles carry the explanations, the member turns the sound on
  queryParams.set("playsinline", "1"); // plays in the page on a phone
  if (typeof window !== "undefined") queryParams.set("origin", window.location.origin);
  queryParams.set("enablejsapi", "1"); // captions size and language set by useYouTubeCaptions
  for (const [key, value] of Object.entries(youtubeCaptionParams(options.captionLocale))) queryParams.set(key, value);

  // Prioritize playlist embed if playlistId is found
  if (playlistId) {
    // For playlist embed, use videoseries?list=...
    queryParams.set("list", playlistId);
    // If a videoId was also found, it becomes the first video in the playlist context
    const path = videoId ? videoId : "videoseries";
    return `${baseEmbedUrl}${path}?${queryParams.toString()}`;
  }
  // Otherwise, embed the single video if videoId is found
  else if (videoId) {
    // If looping a single video, playlist param needs to be the videoId itself
    // if (options.loop) queryParams.set('playlist', videoId);
    return `${baseEmbedUrl}${videoId}?${queryParams.toString()}`;
  }

  // If neither videoId nor playlistId could be extracted
  return null;
}

/**
 * Player parameters that turn the captions on in the app locale: YouTube shows the track in that language when the
 * video has one, else the track it picks; the viewer can still choose an automatic translation in the player's menu,
 * which follows the same locale. Empty without a locale.
 */
export function youtubeCaptionParams(locale: string | null | undefined): Record<string, string> {
  if (!locale) return {};
  return { cc_load_policy: "1", cc_lang_pref: youtubeCaptionLanguage(locale), hl: locale };
}

/** YouTube's caption language for an app locale: "zh-Hans" for Simplified Chinese, the language alone for the others. */
export function youtubeCaptionLanguage(locale: string): string {
  return locale === "zh-CN" ? "zh-Hans" : locale.split("-")[0];
}

/** A caption track as the YouTube player lists it (getOption("captions", "tracklist")). */
export interface YouTubeCaptionTrack {
  languageCode?: string;
  languageName?: string;
  kind?: string;
  is_translateable?: boolean;
  translationLanguage?: { languageCode: string; languageName?: string } | null;
  [key: string]: unknown;
}

const sameCaptionLanguage = (code: string | undefined, language: string) => {
  if (!code) return false;
  const track = code.toLowerCase();
  const wanted = language.toLowerCase();
  if (wanted === "zh-hans") return ["zh-hans", "zh-cn", "zh-sg", "zh"].includes(track);
  return track === wanted || track.startsWith(`${wanted}-`);
};

/**
 * The caption track to show in `language`: the video's own track in that language (written before automatic), else a
 * track that YouTube translates automatically into it. Null when the video has no captions at all.
 */
export function captionTrackFor(
  tracks: YouTubeCaptionTrack[],
  language: string,
  translationLanguages: Array<{ languageCode?: string; languageName?: string }> = [],
): YouTubeCaptionTrack | null {
  const own = tracks.filter((track) => sameCaptionLanguage(track.languageCode, language));
  const written = (list: YouTubeCaptionTrack[]) => list.find((track) => track.kind !== "asr") ?? list[0];
  if (own.length > 0) return { ...written(own), translationLanguage: null };
  const translatable = tracks.filter((track) => track.is_translateable !== false);
  if (translatable.length === 0) return null;
  const target = translationLanguages.find((entry) => sameCaptionLanguage(entry.languageCode, language));
  const translationLanguage = target?.languageName
    ? { languageCode: target.languageCode ?? language, languageName: target.languageName }
    : { languageCode: target?.languageCode ?? language };
  return { ...written(translatable), translationLanguage };
}

/**
 * Player of one video, loaded only after a tap: privacy-enhanced domain, playing at once, no suggestions from other
 * channels, subtitles in the page language from the start. `muted` while something else speaks (a timer, a coach).
 * YouTube's logo, title and controls are left as they are (its developer policies forbid hiding them).
 */
export function youtubePlayerUrl(videoId: string, options: { locale: string; muted?: boolean }): string {
  const params = new URLSearchParams({
    autoplay: "1",
    playsinline: "1",
    rel: "0",
    enablejsapi: "1",
    ...youtubeCaptionParams(options.locale),
  });
  if (options.muted) params.set("mute", "1");
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params}`;
}

const VIDEO_ID = /^[\w-]{11}$/;

/** The id of a YouTube video from any of its addresses (watch, youtu.be, embed, shorts), null otherwise. */
export function youtubeVideoId(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const { hostname, pathname, searchParams } = new URL(url);
    let id: string | null = null;
    if (hostname === "youtu.be") id = pathname.slice(1);
    else if (/(^|\.)youtube(-nocookie)?\.com$/.test(hostname)) {
      if (pathname === "/watch") id = searchParams.get("v");
      else id = /^\/(?:embed|shorts)\/([^/?#]+)/.exec(pathname)?.[1] ?? null;
    }
    return id && VIDEO_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** The page of a video on YouTube itself: the credit link shown with every embedded player. */
export function youtubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

/** YouTube's 16:9 preview image of a video (320×180, without black bars), null when the address is not YouTube. */
export function youtubeThumbnailUrl(url: string | null | undefined): string | null {
  const id = youtubeVideoId(url);
  return id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null;
}
