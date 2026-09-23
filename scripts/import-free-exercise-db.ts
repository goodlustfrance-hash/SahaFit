/**
 * Imports the public-domain "free-exercise-db" dataset (https://github.com/yuhonas/free-exercise-db, Unlicense)
 * with its French translation into the SahaFit database.
 *
 * Usage: pnpm run import:exercise-db
 *
 * Data files (data/free-exercise-db/):
 *  - exercises.json        original dataset (English)
 *  - translations-fr.json  [{ id, name_fr, instructions_fr[] }]
 *  - videos.json           optional { [exerciseId]: "<YouTube video id>" }
 */
import path from "path";
import fs from "fs";

import slugify from "slugify";
import { ExerciseAttributeNameEnum as N, ExerciseAttributeValueEnum as V, PrismaClient } from "@prisma/client";

// Load environment files like Next.js does (.env.local first, then .env). Variables already set are kept.
for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(path.join(process.cwd(), file))) process.loadEnvFile(path.join(process.cwd(), file));
}

// Neon puts an idle database to sleep: give the first connection time to wake it up
if (process.env.DATABASE_URL && !/connect_timeout=/.test(process.env.DATABASE_URL)) {
  process.env.DATABASE_URL += (process.env.DATABASE_URL.includes("?") ? "&" : "?") + "connect_timeout=30";
}

const prisma = new PrismaClient();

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
const DIR = path.join(process.cwd(), "data", "free-exercise-db");
const IMAGE_BASE = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises";

interface SourceExercise {
  id: string;
  name: string;
  level: string;
  mechanic: string | null;
  equipment: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  category: string;
  images: string[];
}

interface Translation {
  id: string;
  name_fr: string;
  instructions_fr: string[];
}

const TYPE_MAP: Record<string, V> = {
  strength: V.STRENGTH,
  stretching: V.STRETCHING,
  plyometrics: V.PLYOMETRICS,
  strongman: V.STRONGMAN,
  powerlifting: V.POWERLIFTING,
  cardio: V.CARDIO,
  "olympic weightlifting": V.WEIGHTLIFTING,
};

const EQUIPMENT_MAP: Record<string, V> = {
  "body only": V.BODY_ONLY,
  machine: V.MACHINE,
  other: V.OTHER,
  "foam roll": V.FOAM_ROLL,
  kettlebells: V.KETTLEBELLS,
  dumbbell: V.DUMBBELL,
  cable: V.CABLE,
  barbell: V.BARBELL,
  bands: V.BANDS,
  "medicine ball": V.MEDICINE_BALL,
  "exercise ball": V.SWISS_BALL,
  "e-z curl bar": V.EZ_BAR,
};

const MUSCLE_MAP: Record<string, V> = {
  abdominals: V.ABDOMINALS,
  hamstrings: V.HAMSTRINGS,
  adductors: V.ADDUCTORS,
  quadriceps: V.QUADRICEPS,
  biceps: V.BICEPS,
  shoulders: V.SHOULDERS,
  chest: V.CHEST,
  "middle back": V.BACK,
  "lower back": V.BACK,
  lats: V.BACK,
  calves: V.CALVES,
  glutes: V.GLUTES,
  triceps: V.TRICEPS,
  traps: V.TRAPS,
  forearms: V.FOREARMS,
  neck: V.NECK,
  abductors: V.ABDUCTORS,
};

function mapEquipment(e: SourceExercise): V[] {
  const base = e.equipment ? (EQUIPMENT_MAP[e.equipment] ?? V.OTHER) : V.BODY_ONLY;
  const name = e.name.toLowerCase();
  const generic = base === V.BODY_ONLY || base === V.OTHER;
  if (generic && /(pull[- ]?up|chin[- ]?up|muscle[- ]?up|hanging)/.test(name)) return [V.PULLUP_BAR];
  if (generic && /\bplate\b/.test(name)) return [V.WEIGHT_PLATE];
  if (generic && /\bbench\b/.test(name)) return [V.BENCH];
  return [base];
}

function mapMuscles(e: SourceExercise): { primary: V[]; secondary: V[] } {
  const primary = new Set<V>(e.primaryMuscles.map((m) => MUSCLE_MAP[m]).filter(Boolean));
  if (e.primaryMuscles.includes("lats")) primary.add(V.LATS);
  if (/(oblique|side bend|twist|woodchop|wood chop|windmill|side plank)/i.test(e.name)) primary.add(V.OBLIQUES);
  const secondary = new Set<V>(e.secondaryMuscles.map((m) => MUSCLE_MAP[m]).filter(Boolean));
  for (const p of primary) secondary.delete(p);
  return { primary: [...primary], secondary: [...secondary] };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toHtml = (steps: string[]) => steps.map((s) => `<p>${escapeHtml(s)}</p>`).join("");
const slug = (s: string) => slugify(s, { lower: true, strict: true, locale: "fr" });

async function main() {
  await waitForDatabase();

  const source: SourceExercise[] = JSON.parse(fs.readFileSync(path.join(DIR, "exercises.json"), "utf8"));
  const translations: Translation[] = JSON.parse(fs.readFileSync(path.join(DIR, "translations-fr.json"), "utf8"));
  const videosPath = path.join(DIR, "videos.json");
  const videos: Record<string, string> = fs.existsSync(videosPath) ? JSON.parse(fs.readFileSync(videosPath, "utf8")) : {};
  const frById = new Map(translations.map((t) => [t.id, t]));

  // Attribute names and values, cached to keep the number of queries low
  const nameIds = new Map<N, string>();
  for (const name of Object.values(N)) {
    const row =
      (await prisma.exerciseAttributeName.findFirst({ where: { name } })) ??
      (await prisma.exerciseAttributeName.create({ data: { name } }));
    nameIds.set(name, row.id);
  }

  const valueIds = new Map<string, string>();
  const valueId = async (name: N, value: V) => {
    const key = `${name}:${value}`;
    if (!valueIds.has(key)) {
      const attributeNameId = nameIds.get(name)!;
      const row =
        (await prisma.exerciseAttributeValue.findFirst({ where: { attributeNameId, value } })) ??
        (await prisma.exerciseAttributeValue.create({ data: { attributeNameId, value } }));
      valueIds.set(key, row.id);
    }
    return valueIds.get(key)!;
  };

  const usedSlugs = new Set((await prisma.exercise.findMany({ select: { slug: true } })).map((e) => e.slug).filter(Boolean) as string[]);
  const uniqueSlug = (base: string, fallback: string) => {
    const root = base || fallback;
    let candidate = root;
    for (let i = 2; usedSlugs.has(candidate); i++) candidate = `${root}-${i}`;
    usedSlugs.add(candidate);
    return candidate;
  };

  let imported = 0;
  let missingTranslation = 0;

  for (const e of source) {
    const fr = frById.get(e.id);
    if (!fr) missingTranslation++;

    // Stable key: re-running the import updates exercises instead of duplicating them
    const slugEn = `fedb-${slug(e.id)}`;
    const videoId = videos[e.id];
    const data = {
      name: fr?.name_fr ?? e.name,
      nameEn: e.name,
      description: toHtml(fr?.instructions_fr ?? e.instructions),
      descriptionEn: toHtml(e.instructions),
      fullVideoUrl: videoId ? `https://www.youtube.com/embed/${videoId}` : null,
      fullVideoImageUrl: e.images[0] ? `${IMAGE_BASE}/${e.images[0]}` : null,
    };

    const existing = await prisma.exercise.findUnique({
      where: { slugEn },
      select: { id: true, fullVideoUrl: true, fullVideoImageUrl: true },
    });
    // Media already set (Admin → Exercices, or `pnpm run videos:sync`) are never overwritten here
    const exercise = existing
      ? await prisma.exercise.update({
          where: { id: existing.id },
          data: {
            ...data,
            fullVideoUrl: existing.fullVideoUrl ?? data.fullVideoUrl,
            fullVideoImageUrl: existing.fullVideoImageUrl ?? data.fullVideoImageUrl,
          },
        })
      : await prisma.exercise.create({ data: { ...data, slugEn, slug: uniqueSlug(slug(data.name), slugEn) } });

    const { primary, secondary } = mapMuscles(e);
    const attrs: Array<[N, V]> = [
      [N.TYPE, TYPE_MAP[e.category] ?? V.STRENGTH],
      ...primary.map((m): [N, V] => [N.PRIMARY_MUSCLE, m]),
      ...secondary.map((m): [N, V] => [N.SECONDARY_MUSCLE, m]),
      ...mapEquipment(e).map((q): [N, V] => [N.EQUIPMENT, q]),
    ];
    if (e.mechanic) attrs.push([N.MECHANICS_TYPE, e.mechanic === "isolation" ? V.ISOLATION : V.COMPOUND]);

    const rows = [];
    for (const [name, value] of attrs) {
      rows.push({ exerciseId: exercise.id, attributeNameId: nameIds.get(name)!, attributeValueId: await valueId(name, value) });
    }
    await prisma.exerciseAttribute.deleteMany({ where: { exerciseId: exercise.id } });
    await prisma.exerciseAttribute.createMany({ data: rows, skipDuplicates: true });

    imported++;
    if (imported % 50 === 0) console.log(`  ${imported}/${source.length}`);
  }

  console.log(`Imported or updated: ${imported}`);
  console.log(`Without French translation (English used): ${missingTranslation}`);
  console.log(`With a video: ${source.filter((e) => videos[e.id]).length}`);
  console.log(`Total exercises in database: ${await prisma.exercise.count()}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
