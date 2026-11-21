import { describe, expect, it } from "vitest";

import {
  captionTrackFor,
  getYouTubeEmbedUrl,
  youtubeCaptionLanguage,
  youtubePlayerUrl,
  youtubeThumbnailUrl,
  youtubeVideoId,
  youtubeWatchUrl,
} from "./youtube";

/** Player parameters that hide YouTube's branding or title, or switch off a standard control. */
const HIDING_PARAMETERS = ["modestbranding", "showinfo", "fs", "disablekb", "iv_load_policy", "controls"];

describe("YouTube addresses", () => {
  it("finds the video id in every kind of address", () => {
    for (const url of [
      "https://www.youtube.com/watch?v=Ir_34nxrk1Q",
      "https://youtu.be/Ir_34nxrk1Q",
      "https://www.youtube.com/embed/Ir_34nxrk1Q?rel=0",
      "https://www.youtube-nocookie.com/embed/Ir_34nxrk1Q",
      "https://m.youtube.com/shorts/Ir_34nxrk1Q",
    ]) {
      expect(youtubeVideoId(url)).toBe("Ir_34nxrk1Q");
    }
  });

  it("refuses what is not a YouTube video", () => {
    for (const url of ["https://vimeo.com/123", "https://example.com/embed/Ir_34nxrk1Q", "https://www.youtube.com/watch?v=short", "", null, "not a url"]) {
      expect(youtubeVideoId(url)).toBeNull();
    }
  });

  it("gives the 16:9 preview image of the video", () => {
    expect(youtubeThumbnailUrl("https://youtu.be/Ir_34nxrk1Q")).toBe("https://i.ytimg.com/vi/Ir_34nxrk1Q/mqdefault.jpg");
    expect(youtubeThumbnailUrl("https://cdn.example.com/move.mp4")).toBeNull();
  });

  it("links to the video on YouTube", () => {
    expect(youtubeWatchUrl("Ir_34nxrk1Q")).toBe("https://www.youtube.com/watch?v=Ir_34nxrk1Q");
  });
});

describe("YouTube players", () => {
  it("embeds an exercise video on the privacy-enhanced domain, muted, with the standard player", () => {
    const embed = new URL(getYouTubeEmbedUrl("https://www.youtube.com/watch?v=Ir_34nxrk1Q", { captionLocale: "fr" }) ?? "");
    expect(embed.origin + embed.pathname).toBe("https://www.youtube-nocookie.com/embed/Ir_34nxrk1Q");
    expect(embed.searchParams.get("rel")).toBe("0");
    expect(embed.searchParams.get("mute")).toBe("1");
    expect(embed.searchParams.get("playsinline")).toBe("1");
    expect(embed.searchParams.get("enablejsapi")).toBe("1");
    expect(embed.searchParams.get("cc_load_policy")).toBe("1");
    expect(embed.searchParams.get("cc_lang_pref")).toBe("fr");
    expect(embed.searchParams.has("autoplay")).toBe(false);
    for (const parameter of HIDING_PARAMETERS) expect(embed.searchParams.has(parameter)).toBe(false);
  });

  it("starts the exercise video at once only when asked, and leaves the captions alone without a locale", () => {
    const embed = new URL(getYouTubeEmbedUrl("https://youtu.be/Ir_34nxrk1Q", { autoplay: true }) ?? "");
    expect(embed.searchParams.get("autoplay")).toBe("1");
    expect(embed.searchParams.has("cc_load_policy")).toBe(false);
  });

  it("embeds a playlist, and nothing for another site", () => {
    const playlist = new URL(getYouTubeEmbedUrl("https://www.youtube.com/playlist?list=PL123") ?? "");
    expect(playlist.pathname).toBe("/embed/videoseries");
    expect(playlist.searchParams.get("list")).toBe("PL123");
    expect(getYouTubeEmbedUrl("https://vimeo.com/123")).toBeNull();
    expect(getYouTubeEmbedUrl("")).toBeNull();
  });

  it("plays a move's video after the tap with the standard player, muted on request", () => {
    const player = new URL(youtubePlayerUrl("Ir_34nxrk1Q", { locale: "zh-CN", muted: true }));
    expect(player.origin + player.pathname).toBe("https://www.youtube-nocookie.com/embed/Ir_34nxrk1Q");
    expect(player.searchParams.get("autoplay")).toBe("1");
    expect(player.searchParams.get("rel")).toBe("0");
    expect(player.searchParams.get("playsinline")).toBe("1");
    expect(player.searchParams.get("mute")).toBe("1");
    expect(player.searchParams.get("cc_lang_pref")).toBe("zh-Hans");
    for (const parameter of HIDING_PARAMETERS) expect(player.searchParams.has(parameter)).toBe(false);
    expect(new URL(youtubePlayerUrl("Ir_34nxrk1Q", { locale: "fr" })).searchParams.has("mute")).toBe(false);
  });
});

describe("YouTube captions", () => {
  const french = { languageCode: "fr", kind: "", is_translateable: true, vss_id: ".fr" };
  const frenchAuto = { languageCode: "fr", kind: "asr", is_translateable: true, vss_id: "a.fr" };
  const english = { languageCode: "en-US", kind: "", is_translateable: true, vss_id: ".en-US" };

  it("names the caption language of each app locale", () => {
    expect(youtubeCaptionLanguage("fr")).toBe("fr");
    expect(youtubeCaptionLanguage("zh-CN")).toBe("zh-Hans");
    expect(youtubeCaptionLanguage("pt")).toBe("pt");
  });

  it("keeps the video's own track in the member's language, written before automatic", () => {
    expect(captionTrackFor([frenchAuto, french, english], "fr")).toEqual({ ...french, translationLanguage: null });
    expect(captionTrackFor([frenchAuto, english], "en")).toEqual({ ...english, translationLanguage: null });
  });

  it("translates another track automatically when the language is missing", () => {
    expect(captionTrackFor([frenchAuto, french], "ar")).toEqual({ ...french, translationLanguage: { languageCode: "ar" } });
    const languages = [{ languageCode: "zh-Hans", languageName: "Chinese (Simplified)" }];
    expect(captionTrackFor([frenchAuto], "zh-Hans", languages)).toEqual({
      ...frenchAuto,
      translationLanguage: { languageCode: "zh-Hans", languageName: "Chinese (Simplified)" },
    });
  });

  it("gives nothing without a track that can be shown", () => {
    expect(captionTrackFor([], "fr")).toBeNull();
    expect(captionTrackFor([{ languageCode: "de", is_translateable: false }], "ru")).toBeNull();
  });
});
