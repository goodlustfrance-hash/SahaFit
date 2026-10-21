/**
 * Program and combat covers. The photos of the open free-exercise-db dataset have no established rights (their
 * upstream says they were collected on the internet and must not be used commercially, THIRD_PARTY_NOTICES.md): no
 * cover shows them any more. The generator gives SahaFit's own cover instead, and the programs saved earlier with a
 * dataset photo show it too, without touching the database. scripts/program-cover.mjs draws that cover.
 *
 * The exercise thumbnails of the workout builder, the sessions, HIIT and the statistics still show the dataset photos:
 * they wait for photos owned or licensed by Software4u LLC.
 */

/** SahaFit's own cover: the brand's night gradient with the gold dumbbell (public/images/programs). */
export const SAHAFIT_PROGRAM_COVER = "/images/programs/sahafit-cover.webp";

/** A photo of the free-exercise-db dataset, from jsDelivr or GitHub, whatever its branch or file. */
const FREE_EXERCISE_DB_PHOTO = new RegExp(
  String.raw`^https?://(?:cdn\.jsdelivr\.net/gh/yuhonas/free-exercise-db@` +
    String.raw`|(?:raw\.githubusercontent\.com|github\.com)/yuhonas/free-exercise-db/)`,
  "i",
);

export function isFreeExerciseDbPhoto(url: string | null | undefined): boolean {
  return Boolean(url && FREE_EXERCISE_DB_PHOTO.test(url.trim()));
}

/** The cover to show for a program's stored picture: SahaFit's own one in place of a dataset photo. */
export function programCover(image: string): string {
  return isFreeExerciseDbPhoto(image) ? SAHAFIT_PROGRAM_COVER : image;
}
