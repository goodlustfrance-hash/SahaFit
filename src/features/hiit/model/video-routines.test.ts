import { describe, expect, it } from "vitest";

import {
  VIDEO_ROUTINES,
  VIDEO_ROUTINE_CATEGORIES,
  needsCaptions,
  routineEmbedUrl,
  routineThumbnailUrl,
  routineWatchUrl,
  routinesByCategory,
} from "./video-routines";

describe("video routines", () => {
  it("uses valid, distinct YouTube ids", () => {
    for (const routine of VIDEO_ROUTINES) expect(routine.videoId).toMatch(/^[A-Za-z0-9_-]{11}$/);
    const ids = VIDEO_ROUTINES.map((routine) => routine.videoId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("offers at least three sessions in every category, with a French one first", () => {
    const groups = routinesByCategory();
    expect(groups.map(([category]) => category)).toEqual([...VIDEO_ROUTINE_CATEGORIES]);
    for (const [category, list] of groups) {
      expect({ category, count: list.length >= 3 }).toEqual({ category, count: true });
      expect({ category, first: list[0].language }).toEqual({ category, first: "fr" });
    }
  });

  it("keeps French videos before the others inside each category", () => {
    for (const [category, list] of routinesByCategory()) {
      const firstOther = list.findIndex((routine) => routine.language !== "fr");
      const lastFrench = list.map((routine) => routine.language).lastIndexOf("fr");
      expect({ category, ordered: firstOther === -1 || lastFrench < firstOther }).toEqual({ category, ordered: true });
    }
  });

  it("matches each category's promise (no jumps in low impact and walking, 10 minutes or less in express)", () => {
    for (const routine of VIDEO_ROUTINES) {
      expect(routine.minutes).toBeGreaterThan(0);
      expect(routine.minutes).toBeLessThanOrEqual(45);
      if (routine.category === "low_impact" || routine.category === "walking") expect(routine.noJumps).toBe(true);
      if (routine.category === "express") expect(routine.minutes).toBeLessThanOrEqual(10);
      expect(routine.title.trim()).not.toBe("");
      expect(routine.channel.trim()).not.toBe("");
    }
  });

  it("drops empty categories", () => {
    const only = VIDEO_ROUTINES.filter((routine) => routine.category === "tabata");
    expect(routinesByCategory(only).map(([category]) => category)).toEqual(["tabata"]);
  });

  it("builds the thumbnail, the privacy-enhanced player (sound on, after the tap) and the YouTube link", () => {
    expect(routineThumbnailUrl("rBzfjaUZNNw")).toBe("https://i.ytimg.com/vi/rBzfjaUZNNw/hqdefault.jpg");
    const embed = new URL(routineEmbedUrl("-4aTf4TlQnI"));
    expect(embed.origin).toBe("https://www.youtube-nocookie.com");
    expect(embed.pathname).toBe("/embed/-4aTf4TlQnI");
    expect(embed.searchParams.get("autoplay")).toBe("1");
    expect(embed.searchParams.get("rel")).toBe("0");
    expect(embed.searchParams.has("mute")).toBe(false);
    expect(embed.searchParams.has("cc_load_policy")).toBe(false);
    // YouTube's standard player: nothing hides its branding or switches off the full screen
    for (const parameter of ["modestbranding", "showinfo", "fs", "disablekb", "controls"])
      expect(embed.searchParams.has(parameter)).toBe(false);
    expect(routineWatchUrl("-4aTf4TlQnI")).toBe("https://www.youtube.com/watch?v=-4aTf4TlQnI");
  });

  it("turns the subtitles on in the user's language when the coach speaks another one", () => {
    const french = new URL(routineEmbedUrl("-4aTf4TlQnI", "fr"));
    expect(french.searchParams.get("cc_load_policy")).toBe("1");
    expect(french.searchParams.get("cc_lang_pref")).toBe("fr");
    expect(french.searchParams.get("hl")).toBe("fr");
    expect(new URL(routineEmbedUrl("-4aTf4TlQnI", "zh-CN")).searchParams.get("cc_lang_pref")).toBe("zh-Hans");

    expect(needsCaptions({ language: "en" }, "fr")).toBe(true);
    expect(needsCaptions({ language: "fr" }, "es")).toBe(true);
    expect(needsCaptions({ language: "fr" }, "fr")).toBe(false);
    expect(needsCaptions({ language: "en" }, "en")).toBe(false);
    expect(needsCaptions({ language: "none" }, "ar")).toBe(false);
  });
});
