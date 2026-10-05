import { describe, expect, it } from "vitest";

import { adminExercisesHref, adminExercisesSummary, adminExercisesWhere, normalizeQuery, parseMediaFilter } from "./media-filter";

// The SahaFit library only: coaches' own exercises are left out
const TEXT_SEARCH = {
  isCustom: false,
  OR: [
    { name: { contains: "jab", mode: "insensitive" } },
    { nameEn: { contains: "jab", mode: "insensitive" } },
    { slugEn: { contains: "jab", mode: "insensitive" } },
  ],
};
const SAHAFIT = { isCustom: false, slugEn: { startsWith: "sf-" } };

describe("search params", () => {
  it("reads the filter, anything unknown meaning all", () => {
    expect(parseMediaFilter("no-video")).toBe("no-video");
    expect(parseMediaFilter("no-image")).toBe("no-image");
    expect(parseMediaFilter(["no-image", "no-video"])).toBe("no-image");
    expect(parseMediaFilter("toString")).toBe("all");
    expect(parseMediaFilter(undefined)).toBe("all");
  });

  it("trims and caps the text", () => {
    expect(normalizeQuery("  jab ")).toBe("jab");
    expect(normalizeQuery(["teep", "x"])).toBe("teep");
    expect(normalizeQuery(undefined)).toBe("");
    expect(normalizeQuery("x".repeat(500))).toHaveLength(100);
  });
});

describe("adminExercisesWhere", () => {
  it("keeps the previous lists without a filter", () => {
    expect(adminExercisesWhere("jab", "all")).toEqual(TEXT_SEARCH);
    expect(adminExercisesWhere("", "all")).toEqual(SAHAFIT);
  });

  it("combines the filter with the text or the SahaFit list", () => {
    expect(adminExercisesWhere("jab", "no-video")).toEqual({ AND: [TEXT_SEARCH, { OR: [{ fullVideoUrl: null }, { fullVideoUrl: "" }] }] });
    expect(adminExercisesWhere("", "no-image")).toEqual({ AND: [SAHAFIT, { OR: [{ fullVideoImageUrl: null }, { fullVideoImageUrl: "" }] }] });
  });
});

describe("adminExercisesHref", () => {
  it("keeps the search and leaves defaults out", () => {
    expect(adminExercisesHref("", "all")).toBe("/admin/exercises");
    expect(adminExercisesHref("", "no-video")).toBe("/admin/exercises?media=no-video");
    expect(adminExercisesHref("coup de pied", "no-image")).toBe("/admin/exercises?q=coup+de+pied&media=no-image");
    expect(adminExercisesHref("jab&x", "all")).toBe("/admin/exercises?q=jab%26x");
  });
});

describe("adminExercisesSummary", () => {
  it("says how many match, where, and how many are shown", () => {
    expect(adminExercisesSummary("", "all", 42, 42)).toBe("42 exercices parmi les exercices SahaFit (techniques de combat, sac, shadow).");
    expect(adminExercisesSummary("jab", "no-video", 1, 1)).toBe("1 exercice sans vidéo pour « jab ».");
    expect(adminExercisesSummary("", "no-image", 0, 0)).toBe("0 exercice sans photo parmi les exercices SahaFit (techniques de combat, sac, shadow).");
    expect(adminExercisesSummary("press", "all", 143, 60)).toBe(
      "143 exercices pour « press » : les 60 premiers sont affichés, affine la recherche pour voir les autres.",
    );
  });
});
