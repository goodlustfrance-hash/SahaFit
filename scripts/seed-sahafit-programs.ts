/**
 * Adds the SahaFit drills (combat: shadow boxing, heavy bag, sprawls...; TRX; Pilates mat moves) to the exercise library,
 * then fills the public catalogue with one generated program per discipline and level.
 *
 * Usage: pnpm run seed:programs
 * The script is idempotent: drills are updated in place, catalogue programs are rebuilt unless somebody is enrolled.
 */
import path from "path";
import fs from "fs";

import { ExerciseAttributeNameEnum as N, ExerciseAttributeValueEnum as V, PrismaClient } from "@prisma/client";

import { saveGeneratedProgram } from "../src/features/program-generator/model/save-program";
import { allExerciseRefs } from "../src/features/program-generator/model/generator-templates";
import { type GeneratorInput } from "../src/features/program-generator/model/build-program-plan";
import { PILATES_PROGRAMS } from "../src/features/pilates/model/pilates-programs";
import { ALL_DRILLS } from "./technique-drills";

for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(path.join(process.cwd(), file))) process.loadEnvFile(path.join(process.cwd(), file));
}
if (process.env.DATABASE_URL && !/connect_timeout=/.test(process.env.DATABASE_URL)) {
  process.env.DATABASE_URL += (process.env.DATABASE_URL.includes("?") ? "&" : "?") + "connect_timeout=30";
}

const prisma = new PrismaClient();

const DRILLS = ALL_DRILLS;

const CATALOGUE: Array<GeneratorInput & { slug: string }> = [
  {
    slug: "fitness-debutant",
    discipline: "fitness",
    level: "beginner",
    goals: ["stay_fit"],
    sessionsPerWeek: 3,
    sessionMinutes: 30,
    weeks: 4,
    equipment: "bodyweight",
  },
  {
    slug: "fitness-prise-de-muscle",
    discipline: "fitness",
    level: "advanced",
    goals: ["build_muscle"],
    sessionsPerWeek: 4,
    sessionMinutes: 60,
    weeks: 8,
    equipment: "gym",
  },
  {
    slug: "fitness-perte-de-poids",
    discipline: "fitness",
    level: "intermediate",
    goals: ["lose_weight"],
    sessionsPerWeek: 3,
    sessionMinutes: 45,
    weeks: 6,
    equipment: "home",
  },
  {
    slug: "boxe-debutant",
    discipline: "boxing",
    level: "beginner",
    goals: ["stay_fit"],
    sessionsPerWeek: 3,
    sessionMinutes: 45,
    weeks: 4,
    equipment: "home",
  },
  {
    slug: "boxe-intermediaire",
    discipline: "boxing",
    level: "intermediate",
    goals: ["improve_endurance"],
    sessionsPerWeek: 4,
    sessionMinutes: 60,
    weeks: 8,
    equipment: "gym",
  },
  {
    slug: "boxe-thai-debutant",
    discipline: "muay_thai",
    level: "beginner",
    goals: ["stay_fit"],
    sessionsPerWeek: 3,
    sessionMinutes: 45,
    weeks: 4,
    equipment: "home",
  },
  {
    slug: "boxe-thai-intermediaire",
    discipline: "muay_thai",
    level: "intermediate",
    goals: ["improve_endurance"],
    sessionsPerWeek: 4,
    sessionMinutes: 60,
    weeks: 8,
    equipment: "gym",
  },
  {
    slug: "mma-debutant",
    discipline: "mma",
    level: "beginner",
    goals: ["stay_fit"],
    sessionsPerWeek: 3,
    sessionMinutes: 45,
    weeks: 4,
    equipment: "home",
  },
  {
    slug: "mma-competition",
    discipline: "mma",
    level: "advanced",
    goals: ["competition"],
    sessionsPerWeek: 5,
    sessionMinutes: 60,
    weeks: 8,
    equipment: "gym",
  },
  {
    slug: "grappling-debutant",
    discipline: "grappling",
    level: "beginner",
    goals: ["stay_fit"],
    sessionsPerWeek: 3,
    sessionMinutes: 45,
    weeks: 4,
    equipment: "home",
  },
  {
    slug: "trx-debutant",
    discipline: "fitness",
    level: "beginner",
    goals: ["stay_fit"],
    sessionsPerWeek: 3,
    sessionMinutes: 30,
    weeks: 4,
    equipment: "trx",
    title: "TRX débutant : corps entier aux sangles",
  },
  {
    slug: "trx-force-gainage",
    discipline: "fitness",
    level: "intermediate",
    goals: ["build_muscle"],
    sessionsPerWeek: 4,
    sessionMinutes: 45,
    weeks: 6,
    equipment: "trx",
    title: "TRX force et gainage",
  },
  {
    slug: "grappling-force",
    discipline: "grappling",
    level: "intermediate",
    goals: ["get_stronger"],
    sessionsPerWeek: 4,
    sessionMinutes: 60,
    weeks: 8,
    equipment: "gym",
  },
  ...PILATES_PROGRAMS,
];

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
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

const VIDEOS_PATH = path.join(process.cwd(), "data", "free-exercise-db", "videos.json");

async function seedDrills() {
  // Same file as the open dataset: drills are keyed by their slug, found with `pnpm run videos:find`
  const videos: Record<string, string> = fs.existsSync(VIDEOS_PATH) ? JSON.parse(fs.readFileSync(VIDEOS_PATH, "utf8")) : {};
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

  for (const drill of DRILLS) {
    const data = {
      name: drill.name,
      nameEn: drill.nameEn,
      description: toHtml(drill.steps),
      descriptionEn: toHtml(drill.stepsEn),
      fullVideoImageUrl: drill.image ?? null,
      fullVideoUrl: videos[drill.slug] ? `https://www.youtube.com/embed/${videos[drill.slug]}` : null,
    };
    const existing = await prisma.exercise.findUnique({
      where: { slugEn: drill.slug },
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
      : await prisma.exercise.create({ data: { ...data, slugEn: drill.slug, slug: drill.slug } });

    const rows = [
      { exerciseId: exercise.id, attributeNameId: typeName, attributeValueId: await valueId(typeName, drill.type ?? V.CARDIO) },
      { exerciseId: exercise.id, attributeNameId: equipmentName, attributeValueId: await valueId(equipmentName, drill.equipment) },
    ];
    for (const muscle of drill.muscles) {
      rows.push({ exerciseId: exercise.id, attributeNameId: muscleName, attributeValueId: await valueId(muscleName, muscle) });
    }
    await prisma.exerciseAttribute.deleteMany({ where: { exerciseId: exercise.id } });
    await prisma.exerciseAttribute.createMany({ data: rows, skipDuplicates: true });
    console.log(`  drill  ${drill.name}`);
  }
}

async function main() {
  await waitForDatabase();

  console.log("SahaFit drills:");
  await seedDrills();

  const missing = allExerciseRefs().filter((ref) => ref.startsWith("sf-") && !DRILLS.some((d) => d.slug === ref));
  if (missing.length > 0) throw new Error(`Drills used by the generator but not defined here: ${missing.join(", ")}`);

  console.log("Catalogue programs:");
  for (const { slug, ...input } of CATALOGUE) {
    try {
      const saved = await saveGeneratedProgram(prisma, input, { ownerId: null, fixedSlug: slug });
      console.log(`  program  ${slug}: ${saved.sessions} sessions, ${saved.exercises} exercises`);
    } catch (error) {
      if (error instanceof Error && error.message === "PROGRAM_HAS_ENROLLMENTS") {
        console.log(`  program  ${slug}: kept as is, users are enrolled`);
      } else {
        throw error;
      }
    }
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
