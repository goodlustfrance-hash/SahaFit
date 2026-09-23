/**
 * Pushes data/free-exercise-db/videos.json to the database, without re-running the full imports.
 *
 * Usage:
 *   pnpm run videos:sync            apply the changes
 *   pnpm run videos:sync --dry-run  only print them
 *
 * Only videos managed by this pipeline are touched: an exercise whose video was set by hand in
 * Admin → Exercices (a hosted GIF/MP4, or a YouTube video that is neither in videos.json nor in
 * videos-rejected.json) is left alone. To remove a video, delete it from videos.json AND add its id to
 * videos-rejected.json, so that this script clears it and the search never proposes it again.
 */
import path from "path";
import fs from "fs";

import slugify from "slugify";
import { PrismaClient } from "@prisma/client";

// Load environment files like Next.js does (.env.local first, then .env). Variables already set are kept.
for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(path.join(process.cwd(), file))) process.loadEnvFile(path.join(process.cwd(), file));
}
// Neon puts the database to sleep: give it time to wake up
if (process.env.DATABASE_URL && !/connect_timeout=/.test(process.env.DATABASE_URL)) {
  process.env.DATABASE_URL += (process.env.DATABASE_URL.includes("?") ? "&" : "?") + "connect_timeout=30";
}

const DIR = path.join(process.cwd(), "data", "free-exercise-db");
const DRY_RUN = process.argv.includes("--dry-run");

const prisma = new PrismaClient();

const readJson = <T>(file: string, fallback: T): T =>
  fs.existsSync(path.join(DIR, file)) ? JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8")) : fallback;
// Same slug rule as scripts/import-free-exercise-db.ts
const slug = (s: string) => slugify(s, { lower: true, strict: true, locale: "fr" });
const embed = (videoId: string) => `https://www.youtube.com/embed/${videoId}`;
const youtubeId = (url: string) => url.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/)?.[1] ?? null;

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

async function main() {
  const videos = readJson<Record<string, string>>("videos.json", {});
  const rejected = readJson<Record<string, string>>("videos-rejected.json", {});
  const managed = new Set([...Object.values(videos), ...Object.keys(rejected)]);

  // Database key (slugEn) -> videos.json key: drills use their slug, open-dataset exercises "fedb-<id>"
  const dataset = readJson<Array<{ id: string }>>("exercises.json", []);
  const keyBySlugEn = new Map(dataset.map((e) => [`fedb-${slug(e.id)}`, e.id]));

  await waitForDatabase();
  const rows = await prisma.exercise.findMany({
    where: { OR: [{ slugEn: { startsWith: "sf-" } }, { slugEn: { startsWith: "fedb-" } }] },
    select: { id: true, slugEn: true, name: true, fullVideoUrl: true },
  });

  let changed = 0;
  let kept = 0;
  for (const row of rows) {
    const key = row.slugEn!.startsWith("sf-") ? row.slugEn! : keyBySlugEn.get(row.slugEn!);
    if (!key) continue;

    const current = row.fullVideoUrl;
    const currentId = current ? youtubeId(current) : null;
    // A link chosen by the admin: never overwritten here
    if (current && (!currentId || !managed.has(currentId))) {
      if (videos[key] && current !== embed(videos[key])) kept++;
      continue;
    }

    const wanted = videos[key] ? embed(videos[key]) : null;
    if (current === wanted) continue;

    changed++;
    console.log(`${wanted ? (current ? "REPLACE" : "ADD    ") : "REMOVE "} ${row.name}${wanted ? ` -> ${videos[key]}` : ""}`);
    if (!DRY_RUN) await prisma.exercise.update({ where: { id: row.id }, data: { fullVideoUrl: wanted } });
  }

  console.log(`${DRY_RUN ? "Would change" : "Changed"} ${changed} exercises; ${kept} admin-chosen videos left untouched.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
