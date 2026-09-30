import { describe, expect, it } from "vitest";

import { captionTrackFor, youtubeCaptionLanguage, youtubeThumbnailUrl, youtubeVideoId } from "./youtube";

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
