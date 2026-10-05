import type { GeneratorInput } from "@/features/program-generator/model/build-program-plan";

/**
 * The Pilates programs of the public catalogue, one per level (built by the program generator, seeded with
 * scripts/seed-pilates.ts or `pnpm run seed:programs`). The /pilates page links to them by slug.
 */
export const PILATES_PROGRAMS: ReadonlyArray<GeneratorInput & { slug: string }> = [
  {
    slug: "pilates-debutant",
    discipline: "pilates",
    level: "beginner",
    goals: ["stay_fit"],
    sessionsPerWeek: 3,
    sessionMinutes: 30,
    weeks: 4,
    equipment: "bodyweight",
  },
  {
    slug: "pilates-intermediaire",
    discipline: "pilates",
    level: "intermediate",
    goals: ["stay_fit", "get_stronger"],
    sessionsPerWeek: 3,
    sessionMinutes: 45,
    weeks: 6,
    equipment: "bodyweight",
  },
  {
    slug: "pilates-avance",
    discipline: "pilates",
    level: "advanced",
    goals: ["get_stronger"],
    sessionsPerWeek: 4,
    sessionMinutes: 45,
    weeks: 8,
    equipment: "bodyweight",
  },
];
