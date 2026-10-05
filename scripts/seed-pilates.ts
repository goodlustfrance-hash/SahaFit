/**
 * Adds the Pilates mat moves (scripts/pilates-drills.ts) to the exercise library, then builds the three Pilates programs
 * of the catalogue (src/features/pilates/model/pilates-programs.ts), and nothing else.
 *
 * Usage:
 *   npx tsx scripts/seed-pilates.ts            create or update the moves, then (re)build the Pilates programs
 *   npx tsx scripts/seed-pilates.ts --dry-run  only count what would change (read-only)
 *
 * Why a dedicated script: `seed:programs` rebuilds every catalogue program, and dev and production share one database.
 * Moves are matched by slugEn ("sf-pilates-…"). A video or a picture already set on a row (Admin → Exercices, or
 * `pnpm run videos:sync`) is never overwritten: media are only filled when empty, from the videos of videos.json and
 * SahaFit's drawings. With YOUTUBE_API_KEY (the key of `pnpm run videos:find`), every Pilates video is first checked on
 * YouTube: a deleted, private, non-embeddable or blocked-in-France one is left out. A Pilates program somebody is enrolled
 * in is kept as it is. The script is idempotent.
 */
import path from "path";
import fs from "fs";

import { ExerciseAttributeNameEnum as N, ExerciseAttributeValueEnum as V, PrismaClient } from "@prisma/client";

import { saveGeneratedProgram } from "../src/features/program-generator/model/save-program";
import { allExerciseRefs } from "../src/features/program-generator/model/generator-templates";
import { PILATES_PROGRAMS } from "../src/features/pilates/model/pilates-programs";
import { PILATES_MOVES } from "../src/features/pilates/model/pilates-moves";
import { PILATES_DRILLS } from "./pilates-drills";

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
  const slugs = PILATES_DRILLS.map((drill) => drill.slug);
  const duplicated = slugs.filter((slug, i) => slugs.indexOf(slug) !== i);
  if (duplicated.length > 0) throw new Error(`Pilates moves defined twice: ${duplicated.join(", ")}`);
  const unlisted = slugs.filter((slug) => !PILATES_MOVES.some((move) => move.slug === slug));
  const untold = PILATES_MOVES.filter((move) => !slugs.includes(move.slug)).map((move) => move.slug);
  if (unlisted.length > 0 || untold.length > 0) throw new Error(`Moves and levels differ: ${[...unlisted, ...untold].join(", ")}`);
  const missing = allExerciseRefs().filter((ref) => ref.startsWith("sf-pilates-") && !slugs.includes(ref));
  if (missing.length > 0) throw new Error(`Moves used by the generator but not defined: ${missing.join(", ")}`);
}

interface VideoStatus {
  id: string;
  status: { privacyStatus: string; embeddable: boolean };
  contentDetails: { regionRestriction?: { allowed?: string[]; blocked?: string[] } };
}

/** The Pilates videos YouTube can play in the app (same rules as scripts/check-exercise-videos.ts). */
async function playableVideos(videos: Record<string, string>): Promise<Record<string, string>> {
  const pilates = Object.entries(videos).filter(([slug]) => slug.startsWith("sf-pilates-"));
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    console.log("Pilates videos not checked on YouTube (no YOUTUBE_API_KEY): run `pnpm run videos:check` afterwards.");
    return videos;
  }
  const params = new URLSearchParams({ part: "status,contentDetails", id: pilates.map(([, id]) => id).join(","), key });
  const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params}`);
  if (!response.ok) throw new Error(`YouTube answered ${response.status}`);
  const found = new Map((((await response.json()) as { items?: VideoStatus[] }).items ?? []).map((item) => [item.id, item]));
  const kept = { ...videos };
  for (const [slug, id] of pilates) {
    const item = found.get(id);
    const region = item?.contentDetails.regionRestriction;
    const playable =
      item &&
      item.status.privacyStatus !== "private" &&
      item.status.embeddable &&
      !region?.blocked?.includes("FR") &&
      !(region?.allowed && !region.allowed.includes("FR"));
    if (!playable) {
      delete kept[slug];
      console.log(`  video left out (not playable in the app): ${slug} ${id}`);
    }
  }
  return kept;
}

async function seedMoves(videos: Record<string, string>) {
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
  for (const drill of PILATES_DRILLS) {
    const text = { name: drill.name, nameEn: drill.nameEn, description: toHtml(drill.steps), descriptionEn: toHtml(drill.stepsEn) };
    const media = {
      fullVideoUrl: videos[drill.slug] ? `https://www.youtube.com/embed/${videos[drill.slug]}` : null,
      fullVideoImageUrl: drill.image ?? null,
    };
    const attributes = [
      { attributeNameId: typeName, attributeValueId: await valueId(typeName, drill.type ?? V.STABILIZATION) },
      { attributeNameId: equipmentName, attributeValueId: await valueId(equipmentName, drill.equipment) },
    ];
    for (const muscle of drill.muscles) {
      attributes.push({ attributeNameId: muscleName, attributeValueId: await valueId(muscleName, muscle) });
    }

    // One transaction per move: a dropped connection never leaves a move without its attributes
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
  console.log(`Pilates moves: ${created} created, ${updated} updated (${mediaKept} with media kept as they were).`);
}

async function main() {
  checkDefinitions();
  // Reviewed videos only (same file as the open dataset, keyed by the move slug)
  const videos: Record<string, string> = fs.existsSync(VIDEOS_PATH) ? JSON.parse(fs.readFileSync(VIDEOS_PATH, "utf8")) : {};

  await waitForDatabase();

  if (DRY_RUN) {
    const existing = await prisma.exercise.count({ where: { slugEn: { in: PILATES_DRILLS.map((drill) => drill.slug) } } });
    const programs = await prisma.program.count({ where: { slug: { in: PILATES_PROGRAMS.map((program) => program.slug) } } });
    console.log(
      `Dry run: ${PILATES_DRILLS.length - existing} Pilates moves would be created, ${existing} updated; ` +
        `${PILATES_PROGRAMS.length - programs} programs created, ${programs} rebuilt (unless somebody is enrolled). Nothing was written.`,
    );
    return;
  }

  await seedMoves(await playableVideos(videos));

  for (const { slug, ...input } of PILATES_PROGRAMS) {
    try {
      const saved = await saveGeneratedProgram(prisma, input, { ownerId: null, fixedSlug: slug });
      console.log(`Program ${slug}: ${saved.sessions} sessions, ${saved.exercises} exercises.`);
    } catch (error) {
      if (error instanceof Error && error.message === "PROGRAM_HAS_ENROLLMENTS") console.log(`Program ${slug}: kept as is, members are enrolled.`);
      else throw error;
    }
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "Seed failed");
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
