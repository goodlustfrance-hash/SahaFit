import { randomUUID } from "crypto";

import slugify from "slugify";
import { ExerciseAttributeValueEnum, ProgramLevel, ProgramVisibility, type Prisma, type PrismaClient } from "@prisma/client";

import {
  BLOCK_NOTES,
  DISCIPLINE_NAMES,
  EXERCISE_NOTES,
  FAMILY_DESCRIPTIONS,
  GOAL_LABEL,
  GOAL_NAMES,
  LEVEL_NAMES,
  PROGRAM_WORD,
  SESSION_FAMILY,
  SESSION_TITLES,
  WEEK_PHASES,
  WEEK_WORD,
  type Lang,
  type Localized,
} from "./generator-texts";
import { allExerciseRefs, type EquipmentTier } from "./generator-templates";
import { DISCIPLINE_WEEK_TIPS } from "./discipline-week-tips";
import { buildProgramPlan, equipmentFor, goalsOf, type GeneratorInput } from "./build-program-plan";

import { isPremiumProgram } from "@/features/billing/model/program-premium";

const slug = (text: string) => slugify(text, { lower: true, strict: true, locale: "fr" });

/** Same key as scripts/import-free-exercise-db.ts; SahaFit drills already carry their slug */
export const exerciseSlugEn = (ref: string) => (ref.startsWith("sf-") ? ref : `fedb-${slug(ref)}`);

const IMAGE_BASE = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises";
const PROGRAM_IMAGES: Record<GeneratorInput["discipline"], string> = {
  fitness: `${IMAGE_BASE}/Barbell_Squat/0.jpg`,
  boxing: `${IMAGE_BASE}/Heavy_Bag_Thrust/0.jpg`,
  mma: `${IMAGE_BASE}/One-Arm_Kettlebell_Swings/0.jpg`,
  muay_thai: `${IMAGE_BASE}/Rope_Jumping/0.jpg`,
  grappling: `${IMAGE_BASE}/Pullups/0.jpg`,
  // The open dataset has no Pilates photo: SahaFit's own cover (public/images/pilates)
  pilates: "/images/pilates/cover.webp",
};

const LEVELS: Record<GeneratorInput["level"], ProgramLevel> = {
  beginner: ProgramLevel.BEGINNER,
  intermediate: ProgramLevel.INTERMEDIATE,
  advanced: ProgramLevel.ADVANCED,
};

const EQUIPMENT: Record<EquipmentTier, ExerciseAttributeValueEnum[]> = {
  bodyweight: [ExerciseAttributeValueEnum.BODY_ONLY],
  trx: [ExerciseAttributeValueEnum.TRX, ExerciseAttributeValueEnum.BODY_ONLY],
  home: [
    ExerciseAttributeValueEnum.BODY_ONLY,
    ExerciseAttributeValueEnum.DUMBBELL,
    ExerciseAttributeValueEnum.KETTLEBELLS,
    ExerciseAttributeValueEnum.PULLUP_BAR,
  ],
  gym: [
    ExerciseAttributeValueEnum.BARBELL,
    ExerciseAttributeValueEnum.DUMBBELL,
    ExerciseAttributeValueEnum.CABLE,
    ExerciseAttributeValueEnum.MACHINE,
  ],
};

/** Spreads a localized text over the six columns of the Program models: title, titleEn, titleEs... */
function columns<K extends string>(key: K, text: Localized | ((lang: Lang) => string)) {
  const at = (lang: Lang) => (typeof text === "function" ? text(lang) : text[lang]);
  return {
    [key]: at("fr"),
    [`${key}En`]: at("en"),
    [`${key}Es`]: at("es"),
    [`${key}Pt`]: at("pt"),
    [`${key}Ru`]: at("ru"),
    [`${key}ZhCn`]: at("zh"),
  } as Record<K | `${K}En` | `${K}Es` | `${K}Pt` | `${K}Ru` | `${K}ZhCn`, string>;
}

export interface SaveProgramOptions {
  /** Null for a catalogue program visible to everybody */
  ownerId: string | null;
  /** Shown as the coach of the program */
  coachName?: string | null;
  /** The coach's logo (a data URL), shown on the program next to their name. */
  coachImage?: string | null;
  /** Fixed slug, used by the catalogue seed to stay idempotent */
  fixedSlug?: string;
}

export interface SavedProgram {
  id: string;
  slug: string;
  sessions: number;
  exercises: number;
}

export async function saveGeneratedProgram(
  prisma: PrismaClient,
  input: GeneratorInput,
  options: SaveProgramOptions,
): Promise<SavedProgram> {
  // 1. Which exercises exist in this database?
  const slugToRef = new Map(allExerciseRefs().map((ref) => [exerciseSlugEn(ref), ref]));
  const found = await prisma.exercise.findMany({ where: { slugEn: { in: [...slugToRef.keys()] } }, select: { id: true, slugEn: true } });
  const exerciseIdByRef = new Map(found.map((e) => [slugToRef.get(e.slugEn as string) as string, e.id]));

  const plan = buildProgramPlan(input, (ref) => exerciseIdByRef.has(ref));
  const exerciseCount = plan.reduce((sum, week) => sum + week.sessions.reduce((s, session) => s + session.exercises.length, 0), 0);
  if (exerciseCount === 0) throw new Error("NO_EXERCISES_AVAILABLE");

  // 2. Texts
  const custom = input.title?.trim();
  const title = (lang: Lang) =>
    custom || `${PROGRAM_WORD[lang]} ${DISCIPLINE_NAMES[input.discipline][lang]} – ${LEVEL_NAMES[input.level][lang]}`;
  // "Goal: weight loss" or "Goals: weight loss, strength"
  const goals = goalsOf(input);
  const goalText = (lang: Lang) =>
    `${GOAL_LABEL[goals.length > 1 ? "many" : "one"][lang]}${lang === "fr" ? " :" : lang === "zh" ? "：" : ":"} ${goals
      .map((goal) => GOAL_NAMES[goal][lang])
      .join(lang === "zh" ? "、" : ", ")}`;
  const description: Localized = {
    fr: `${input.weeks} semaines, ${input.sessionsPerWeek} séances de ${input.sessionMinutes} minutes par semaine. ${goalText("fr")}. La charge de travail augmente chaque semaine.`,
    en: `${input.weeks} weeks, ${input.sessionsPerWeek} sessions of ${input.sessionMinutes} minutes per week. ${goalText("en")}. The workload increases every week.`,
    es: `${input.weeks} semanas, ${input.sessionsPerWeek} sesiones de ${input.sessionMinutes} minutos por semana. ${goalText("es")}. La carga de trabajo aumenta cada semana.`,
    pt: `${input.weeks} semanas, ${input.sessionsPerWeek} sessões de ${input.sessionMinutes} minutos por semana. ${goalText("pt")}. A carga de trabalho aumenta a cada semana.`,
    ru: `${input.weeks} недель, ${input.sessionsPerWeek} тренировок по ${input.sessionMinutes} минут в неделю. ${goalText("ru")}. Нагрузка растёт каждую неделю.`,
    zh: `${input.weeks} 周，每周 ${input.sessionsPerWeek} 次训练，每次 ${input.sessionMinutes} 分钟。${goalText("zh")}。训练量每周递增。`,
  };

  const programId = randomUUID();
  const programSlug = options.fixedSlug ?? `${slug(title("fr")).slice(0, 60)}-${programId.slice(0, 8)}`;

  // 3. Rows, with ids generated here so that everything is written with a few bulk inserts
  const weekRows: Prisma.ProgramWeekCreateManyInput[] = [];
  const sessionRows: Prisma.ProgramSessionCreateManyInput[] = [];
  const exerciseRows: Prisma.ProgramSessionExerciseCreateManyInput[] = [];
  const setRows: Prisma.ProgramSuggestedSetCreateManyInput[] = [];

  for (const week of plan) {
    const weekId = randomUUID();
    weekRows.push({
      id: weekId,
      programId,
      weekNumber: week.weekNumber,
      ...columns("title", (lang) => (lang === "zh" ? `${WEEK_WORD.zh} ${week.weekNumber} 周` : `${WEEK_WORD[lang]} ${week.weekNumber}`)),
      // General phase text plus the coaching advice of the discipline for that week
      ...columns("description", (lang) => {
        const tip = DISCIPLINE_WEEK_TIPS[input.discipline]?.[week.phase];
        return tip
          ? `${WEEK_PHASES[week.phase][lang]}

${tip[lang]}`
          : WEEK_PHASES[week.phase][lang];
      }),
    });

    for (const session of week.sessions) {
      const sessionId = randomUUID();
      // Session pages are looked up by program slug + session slug only, so the slug must be unique in the whole program
      const sessionSlug = (lang: Lang) =>
        lang === "fr"
          ? `semaine-${week.weekNumber}-${slug(SESSION_TITLES[session.kind].fr)}`
          : `week-${week.weekNumber}-${slug(SESSION_TITLES[session.kind].en)}`;
      sessionRows.push({
        id: sessionId,
        weekId,
        sessionNumber: session.sessionNumber,
        ...columns("title", SESSION_TITLES[session.kind]),
        ...columns("slug", sessionSlug),
        ...columns("description", FAMILY_DESCRIPTIONS[SESSION_FAMILY[session.kind]]),
        equipment: EQUIPMENT[equipmentFor(input)],
        estimatedMinutes: session.estimatedMinutes,
        isPremium: false,
      });

      session.exercises.forEach((exercise, order) => {
        const programExerciseId = randomUUID();
        exerciseRows.push({
          id: programExerciseId,
          sessionId,
          exerciseId: exerciseIdByRef.get(exercise.ref) as string,
          order,
          // Warm-up and cool-down notes also tell the session page where the work of the day starts and ends
          ...columns("instructions", exercise.block === "main" ? EXERCISE_NOTES[exercise.scheme] : BLOCK_NOTES[exercise.block]),
        });
        exercise.sets.forEach((set, setIndex) => {
          setRows.push({ id: randomUUID(), programSessionExerciseId: programExerciseId, setIndex, ...set });
        });
      });
    }
  }

  // Shown as the kind of training on the program page; Pilates is stabilisation work whatever the goal
  const cardioGoal = goals.includes("lose_weight") || goals.includes("improve_endurance");
  const striking = input.discipline === "boxing" || input.discipline === "muay_thai";
  const type =
    input.discipline === "pilates"
      ? ExerciseAttributeValueEnum.STABILIZATION
      : cardioGoal || striking
        ? ExerciseAttributeValueEnum.CARDIO
        : ExerciseAttributeValueEnum.STRENGTH;

  // 4. Write. A fixed slug replaces the previous version of the same catalogue program.
  await prisma.$transaction(
    async (tx) => {
      if (options.fixedSlug) {
        const previous = await tx.program.findUnique({
          where: { slug: options.fixedSlug },
          select: { id: true, _count: { select: { enrollments: true } } },
        });
        if (previous && previous._count.enrollments > 0) throw new Error("PROGRAM_HAS_ENROLLMENTS");
        if (previous) await tx.program.delete({ where: { id: previous.id } });
      }

      await tx.program.create({
        data: {
          id: programId,
          ...columns("slug", () => programSlug),
          ...columns("title", title),
          ...columns("description", description),
          category: input.discipline,
          image: PROGRAM_IMAGES[input.discipline],
          level: LEVELS[input.level],
          type,
          durationWeeks: input.weeks,
          sessionsPerWeek: input.sessionsPerWeek,
          sessionDurationMin: input.sessionMinutes,
          equipment: EQUIPMENT[equipmentFor(input)],
          // The catalogue's rule (beginner free, the other levels Premium): what the gates apply
          isPremium: isPremiumProgram({ ownerId: options.ownerId, level: LEVELS[input.level] }),
          isActive: true,
          visibility: ProgramVisibility.PUBLISHED,
          ownerId: options.ownerId,
        },
      });
      if (options.coachName) {
        // The coach's logo when they gave one (a logo given later reaches their programs too: coach-logo.action.ts)
        const image = options.coachImage || "/sahafit-icon.png";
        await tx.programCoach.create({ data: { programId, name: options.coachName, image, order: 0 } });
      }
      await tx.programWeek.createMany({ data: weekRows });
      await tx.programSession.createMany({ data: sessionRows });
      await tx.programSessionExercise.createMany({ data: exerciseRows });
      await tx.programSuggestedSet.createMany({ data: setRows });
    },
    { timeout: 60_000, maxWait: 20_000 },
  );

  return { id: programId, slug: programSlug, sessions: sessionRows.length, exercises: exerciseRows.length };
}
