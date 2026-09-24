import { describe, expect, it } from "vitest";

import { HIIT_MOVE_KEYS, hiitMoveSlugEn } from "../model/hiit-moves";
import { buildHiitMedia, catalogSnapshot, hiitMoveSlugs, youtubeVideoId } from "./move-media";

import type { ExerciseMediaRow } from "./move-media";

const row = (key: string, patch: Partial<ExerciseMediaRow> = {}): ExerciseMediaRow => ({
  id: `ex-${key}`,
  name: `Nom ${key}`,
  nameEn: `Name ${key}`,
  slugEn: hiitMoveSlugEn(key),
  fullVideoUrl: null,
  fullVideoImageUrl: null,
  ...patch,
});

describe("youtubeVideoId", () => {
  it("reads the id of the usual YouTube links", () => {
    expect(youtubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")).toBe("dQw4w9WgXcQ");
    expect(youtubeVideoId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeVideoId("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0")).toBe("dQw4w9WgXcQ");
    expect(youtubeVideoId("https://m.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("rejects anything else", () => {
    expect(youtubeVideoId("http://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(youtubeVideoId("https://vimeo.com/123456789")).toBeNull();
    expect(youtubeVideoId("https://www.youtube.com/watch?v=<script>")).toBeNull();
    expect(youtubeVideoId("javascript:alert(1)")).toBeNull();
    expect(youtubeVideoId("")).toBeNull();
    expect(youtubeVideoId(null)).toBeNull();
  });
});

describe("buildHiitMedia", () => {
  it("has one entry per catalog move, even with no database row (i18n names, no exercise id)", () => {
    const media = buildHiitMedia([]);
    expect(Object.keys(media).sort()).toEqual([...HIIT_MOVE_KEYS].sort());
    expect(media.burpee).toEqual({ key: "burpee", exerciseId: null, imageUrl: null, videoUrl: null, nameFr: "Burpees", nameEn: "Burpees" });
    expect(media.jumping_jack.nameEn).toBe("Jumping jacks");
  });

  it("maps a row by slug: exercise id, database names, photo first, else the video thumbnail", () => {
    const media = buildHiitMedia([
      row("burpee", { fullVideoImageUrl: "https://cdn.jsdelivr.net/gh/x/Burpee/0.jpg", fullVideoUrl: "https://youtu.be/abcdefghijk" }),
      row("squat", { fullVideoUrl: "https://www.youtube.com/watch?v=abcdefghijk", nameEn: null }),
      row("plank", { fullVideoImageUrl: "javascript:alert(1)", fullVideoUrl: "http://example.com/v" }),
      { ...row("pushup"), slugEn: "fedb-something-else" },
    ]);
    expect(media.burpee).toMatchObject({
      exerciseId: "ex-burpee",
      imageUrl: "https://cdn.jsdelivr.net/gh/x/Burpee/0.jpg",
      videoUrl: "https://youtu.be/abcdefghijk",
      nameFr: "Nom burpee",
      nameEn: "Name burpee",
    });
    // No English name in the database: the i18n one, never an empty string
    expect(media.squat).toMatchObject({ imageUrl: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg", nameEn: "Squat" });
    // Unsafe or non-https media are dropped
    expect(media.plank).toMatchObject({ exerciseId: "ex-plank", imageUrl: null, videoUrl: null });
    // A row of another exercise is ignored
    expect(media.pushup.exerciseId).toBeNull();
  });

  it("queries each slug once", () => {
    const slugs = hiitMoveSlugs();
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toContain(hiitMoveSlugEn("burpee"));
  });
});

describe("catalogSnapshot", () => {
  it("snapshots the moves used, once each, with the i18n names when the page has no data", () => {
    const media = buildHiitMedia([row("burpee")]);
    expect(catalogSnapshot(["burpee", "squat", "burpee"], media)).toEqual({
      burpee: { exerciseId: "ex-burpee", nameFr: "Nom burpee", nameEn: "Name burpee" },
      squat: { exerciseId: null, nameFr: "Squat", nameEn: "Squat" },
    });
    expect(catalogSnapshot(["squat"], {})).toEqual({ squat: { exerciseId: null, nameFr: "Squat", nameEn: "Squat" } });
    // Not an own key of the dictionaries: never an inherited property as a name
    expect(catalogSnapshot(["constructor"], {})).toEqual({ constructor: { exerciseId: null, nameFr: "constructor", nameEn: "constructor" } });
  });
});
