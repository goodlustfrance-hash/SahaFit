import { describe, expect, it } from "vitest";

import { youtubeThumbnailUrl, youtubeVideoId } from "./youtube";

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
