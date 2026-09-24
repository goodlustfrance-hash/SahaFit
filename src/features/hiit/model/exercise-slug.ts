import slugify from "slugify";

/**
 * Database key (Exercise.slugEn) of an exercise reference, without any server dependency.
 *
 * Pure copy of `exerciseSlugEn` in src/features/program-generator/model/save-program.ts, which also imports crypto and Prisma
 * and therefore cannot run in the browser. It must stay identical to the key written by scripts/import-free-exercise-db.ts:
 * `strict` drops the underscores, so "One-Arm_Kettlebell_Swings" becomes "fedb-one-armkettlebellswings" (never write these keys
 * by hand). SahaFit drills already carry their key ("sf-…"). The test compares both helpers on the whole dataset.
 */
const slug = (text: string) => slugify(text, { lower: true, strict: true, locale: "fr" });

export const exerciseSlugEn = (ref: string) => (ref.startsWith("sf-") ? ref : `fedb-${slug(ref)}`);
