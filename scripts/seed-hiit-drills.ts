/**
 * Adds the SahaFit drills of the Cardio HIIT / Tabata module (scripts/hiit-drills.ts) to the exercise library, and nothing else.
 *
 * Usage:
 *   npx tsx scripts/seed-hiit-drills.ts            create or update the HIIT drills
 *   npx tsx scripts/seed-hiit-drills.ts --dry-run  only count what would change (read-only)
 *
 * Why a dedicated script: `seed:programs` also rebuilds the catalogue programs, and dev and production share one database.
 * Rows are matched by slugEn ("sf-…"). A video or a picture already set on a row (Admin → Exercices, or `pnpm run videos:sync`)
 * is never overwritten: media are only filled when empty, from reviewed videos (videos.json). Only counts are printed.
 * The script is idempotent.
 */
import path from "path";
import fs from "fs";

import { ExerciseAttributeNameEnum as N, ExerciseAttributeValueEnum as V, PrismaClient } from "@prisma/client";

import { ALL_DRILLS } from "./technique-drills";
import { HIIT_DRILLS } from "./hiit-drills";

// Load environment files like Next.js does (.env.local first, then .env). Variables already set are kept.
for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(path.join(process.cwd(), file))) process.loadEnvFile(path.join(process.cwd(), file));
}
// Neon puts the database to sleep: give it time to wake up
if (process.env.DATABASE_URL && !/connect_timeout=/.test(process.env.DATABASE_URL)) {
  process.env.DATABASE_URL += (process.env.DATABASE_URL.includes("?") ? "&" : "?") + "connect_timeout=30";
}

const DRY_RUN = process.argv.includes("--dry-run");
const VIDEOS_PATH = path.join(process.cwd(), "data", "free-exercise-db", "videos.json");

const prisma = new PrismaClient();

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// Same description format as the other drills (scripts/seed-sahafit-programs.ts): one paragraph per step
const toHtml = (steps: string[]) => steps.map((s) => `<p>${escapeHtml(s)}</p>`).join("");

async function waitForDatabase(attempts = 6) {
  for (let attempt = 1; ; attempt++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return;
    } catch (error) {
      if (attempt >= attempts) throw error;
      console.log(`Database not reachable yet (it may be waking up), retrying in 5 s... (${attempt}/${attempts - 1})`);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

/** Refuses to run on a definition problem, before touching the database. */
function checkDefinitions() {
  const slugs = HIIT_DRILLS.map((drill) => drill.slug);
  const duplicated = slugs.filter((slug, i) => slugs.indexOf(slug) !== i);
  if (duplicated.length > 0) throw new Error(`HIIT drills defined twice: ${duplicated.join(", ")}`);
  // A slug owned by the combat drills would be rewritten with another content
  const taken = slugs.filter((slug) => ALL_DRILLS.some((drill) => drill.slug === slug));
  if (taken.length > 0) throw new Error(`Slugs already used by other drills: ${taken.join(", ")}`);
  const invalid = HIIT_DRILLS.filter((drill) => !drill.slug.startsWith("sf-") || drill.steps.length === 0 || drill.stepsEn.length === 0);
  if (invalid.length > 0) throw new Error(`Invalid HIIT drills: ${invalid.map((drill) => drill.slug).join(", ")}`);
}

async function main() {
  checkDefinitions();
  // Reviewed videos only (same file as the open dataset, keyed by the drill slug)
  const videos: Record<string, string> = fs.existsSync(VIDEOS_PATH) ? JSON.parse(fs.readFileSync(VIDEOS_PATH, "utf8")) : {};

  await waitForDatabase();

  if (DRY_RUN) {
    const existing = await prisma.exercise.count({ where: { slugEn: { in: HIIT_DRILLS.map((drill) => drill.slug) } } });
    console.log(`Dry run: ${HIIT_DRILLS.length - existing} HIIT drills would be created, ${existing} updated. Nothing was written.`);
    return;
  }

  const nameId = async (name: N) =>
    ((await prisma.exerciseAttributeName.findFirst({ where: { name } })) ?? (await prisma.exerciseAttributeName.create({ data: { name } })))
      .id;
  const valueId = async (attributeNameId: string, value: V) =>
    (
      (await prisma.exerciseAttributeValue.findFirst({ where: { attributeNameId, value } })) ??
      (await prisma.exerciseAttributeValue.create({ data: { attributeNameId, value } }))
    ).id;

  const typeName = await nameId(N.TYPE);
  const muscleName = await nameId(N.PRIMARY_MUSCLE);
  const equipmentName = await nameId(N.EQUIPMENT);

  let created = 0;
  let updated = 0;
  let mediaKept = 0;
  for (const drill of HIIT_DRILLS) {
    const text = {
      name: drill.name,
      nameEn: drill.nameEn,
      description: toHtml(drill.steps),
      descriptionEn: toHtml(drill.stepsEn),
    };
    const media = {
      fullVideoUrl: videos[drill.slug] ? `https://www.youtube.com/embed/${videos[drill.slug]}` : null,
      fullVideoImageUrl: drill.image ?? null,
    };
    const attributes = [
      { attributeNameId: typeName, attributeValueId: await valueId(typeName, drill.type ?? V.CARDIO) },
      { attributeNameId: equipmentName, attributeValueId: await valueId(equipmentName, drill.equipment) },
    ];
    for (const muscle of drill.muscles) {
      attributes.push({ attributeNameId: muscleName, attributeValueId: await valueId(muscleName, muscle) });
    }

    // One transaction per drill: a dropped connection never leaves a drill without its attributes
    await prisma.$transaction(
      async (tx) => {
        const existing = await tx.exercise.findUnique({
          where: { slugEn: drill.slug },
          select: { id: true, fullVideoUrl: true, fullVideoImageUrl: true },
        });
        let exerciseId: string;
        if (existing) {
          // Media are only filled when empty, never replaced
          if (existing.fullVideoUrl || existing.fullVideoImageUrl) mediaKept++;
          await tx.exercise.update({
            where: { id: existing.id },
            data: {
              ...text,
              fullVideoUrl: existing.fullVideoUrl ?? media.fullVideoUrl,
              fullVideoImageUrl: existing.fullVideoImageUrl ?? media.fullVideoImageUrl,
            },
          });
          exerciseId = existing.id;
          updated++;
        } else {
          const row = await tx.exercise.create({ data: { ...text, ...media, slugEn: drill.slug, slug: drill.slug }, select: { id: true } });
          exerciseId = row.id;
          created++;
        }
        await tx.exerciseAttribute.deleteMany({ where: { exerciseId } });
        await tx.exerciseAttribute.createMany({ data: attributes.map((row) => ({ ...row, exerciseId })), skipDuplicates: true });
      },
      { timeout: 30_000 },
    );
  }

  console.log(`HIIT drills: ${created} created, ${updated} updated (${mediaKept} with media kept as they were).`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "Seed failed");
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
