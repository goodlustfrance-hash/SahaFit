import { describe, expect, it } from "vitest";

import { isSitePath } from "./sahafit-image";
import { SAHAFIT_PROGRAM_COVER, isFreeExerciseDbPhoto, programCover } from "./program-cover";

describe("program covers", () => {
  it("recognises the free-exercise-db photos, on jsDelivr or GitHub, whatever the branch", () => {
    for (const url of [
      "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/Barbell_Squat/0.jpg",
      "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@v1/exercises/Pullups/1.jpg",
      "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/Rope_Jumping/0.jpg",
      " HTTPS://CDN.JSDELIVR.NET/gh/yuhonas/free-exercise-db@main/exercises/Heavy_Bag_Thrust/0.jpg",
    ]) {
      expect({ url, dataset: isFreeExerciseDbPhoto(url) }).toEqual({ url, dataset: true });
    }
  });

  it("leaves every other picture alone: SahaFit's own, the admin's uploads, another repository", () => {
    for (const url of [
      "/images/pilates/cover.webp",
      "https://abc123xyz.public.blob.vercel-storage.com/library/cover.jpg",
      "https://cdn.jsdelivr.net/gh/someone/free-exercise-db@main/exercises/Barbell_Squat/0.jpg",
      "https://media.example/yuhonas/free-exercise-db/0.jpg",
      "",
      null,
      undefined,
    ]) {
      expect({ url, dataset: isFreeExerciseDbPhoto(url) }).toEqual({ url, dataset: false });
    }
  });

  it("shows SahaFit's own cover in place of a dataset photo, and a picture the site hosts", () => {
    expect(programCover("https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/Pullups/0.jpg")).toBe(SAHAFIT_PROGRAM_COVER);
    expect(programCover("/images/pilates/cover.webp")).toBe("/images/pilates/cover.webp");
    // A member or coach may keep it when they edit their program: it is one of the site's own pictures
    expect(isSitePath(SAHAFIT_PROGRAM_COVER)).toBe(true);
  });
});
