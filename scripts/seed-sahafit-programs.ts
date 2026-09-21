/**
 * Adds the SahaFit combat drills (shadow boxing, heavy bag, sprawls...) to the exercise library,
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

for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(path.join(process.cwd(), file))) process.loadEnvFile(path.join(process.cwd(), file));
}
if (process.env.DATABASE_URL && !/connect_timeout=/.test(process.env.DATABASE_URL)) {
  process.env.DATABASE_URL += (process.env.DATABASE_URL.includes("?") ? "&" : "?") + "connect_timeout=30";
}

const prisma = new PrismaClient();

interface Drill {
  slug: string;
  name: string;
  nameEn: string;
  steps: string[];
  stepsEn: string[];
  muscles: V[];
  equipment: V;
  image?: string;
}

const IMAGE_BASE = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises";

const DRILLS: Drill[] = [
  {
    slug: "sf-shadow-boxing",
    name: "Shadow boxing",
    nameEn: "Shadow boxing",
    steps: [
      "En garde, mains hautes, menton rentré, poids réparti sur les deux jambes.",
      "Enchaînez directs, crochets et uppercuts dans le vide en vous déplaçant : avancez, reculez, tournez.",
      "Ramenez la main à la garde après chaque coup et expirez à chaque frappe.",
      "Ajoutez esquives et retraits de buste. Accélérez sur les 30 dernières secondes du round.",
    ],
    stepsEn: [
      "Get into your stance: hands high, chin tucked, weight on both legs.",
      "Throw jabs, crosses, hooks and uppercuts in the air while moving forward, backward and sideways.",
      "Bring the hand back to guard after every punch and breathe out on every strike.",
      "Add slips and rolls. Speed up for the last 30 seconds of the round.",
    ],
    muscles: [V.SHOULDERS, V.FULL_BODY],
    equipment: V.BODY_ONLY,
  },
  {
    slug: "sf-shadow-kickboxing",
    name: "Shadow pieds-poings",
    nameEn: "Shadow kickboxing",
    steps: [
      "En garde de boxe thaï, mains hautes, hanches de face.",
      "Enchaînez poings et jambes dans le vide : direct, crochet, low kick, middle kick, teep, genou.",
      "Pivotez sur le pied d'appui à chaque coup de pied et revenez en garde avant d'enchaîner.",
      "Restez relâché, travaillez l'équilibre, puis accélérez en fin de round.",
    ],
    stepsEn: [
      "Get into a Muay Thai stance, hands high, hips square.",
      "Mix punches and kicks in the air: jab, hook, low kick, body kick, teep, knee.",
      "Pivot on the standing foot for every kick and come back to your stance before the next strike.",
      "Stay relaxed, work on balance, then speed up at the end of the round.",
    ],
    muscles: [V.FULL_BODY, V.HIP_FLEXOR],
    equipment: V.BODY_ONLY,
  },
  {
    slug: "sf-shadow-mma",
    name: "Shadow MMA",
    nameEn: "MMA shadow fighting",
    steps: [
      "En garde de MMA, appuis un peu plus bas et plus larges qu'en boxe.",
      "Enchaînez frappes debout, changements de niveau et entrées en jambes dans le vide.",
      "Ajoutez un sprawl toutes les 20 à 30 secondes, puis relevez-vous en garde.",
      "Gardez un rythme constant pendant tout le round.",
    ],
    stepsEn: [
      "Get into an MMA stance, a little lower and wider than a boxing stance.",
      "Chain strikes, level changes and takedown entries in the air.",
      "Add a sprawl every 20 to 30 seconds, then get back to your stance.",
      "Keep a steady pace for the whole round.",
    ],
    muscles: [V.FULL_BODY],
    equipment: V.BODY_ONLY,
  },
  {
    slug: "sf-heavy-bag-punches",
    name: "Sac de frappe : enchaînements de poings",
    nameEn: "Heavy bag: punch combinations",
    steps: [
      "Mettez bandes et gants. Placez-vous à distance de direct du sac.",
      "Travaillez des enchaînements de 2 à 4 coups : direct-direct, direct-crochet, direct-direct-crochet-uppercut.",
      "Tournez autour du sac, ne restez jamais immobile et ramenez toujours les mains à la garde.",
      "Frappez à 70 % de votre puissance et cherchez la précision avant la force.",
    ],
    stepsEn: [
      "Wrap your hands and put gloves on. Stand at jab distance from the bag.",
      "Work combinations of 2 to 4 punches: jab-cross, jab-hook, jab-cross-hook-uppercut.",
      "Circle around the bag, never stand still and always bring your hands back to guard.",
      "Hit at 70% power and look for accuracy before strength.",
    ],
    muscles: [V.SHOULDERS, V.CHEST, V.ABDOMINALS],
    equipment: V.OTHER,
    image: `${IMAGE_BASE}/Heavy_Bag_Thrust/0.jpg`,
  },
  {
    slug: "sf-heavy-bag-power-shots",
    name: "Sac de frappe : frappes en rafale",
    nameEn: "Heavy bag: punch-out intervals",
    steps: [
      "Face au sac, en garde, à distance de crochet.",
      "Pendant toute la durée de la série, enchaînez des directs rapides sans vous arrêter.",
      "Gardez les coudes serrés, les abdominaux gainés et respirez à chaque frappe.",
      "Récupérez en marchant autour du sac avant la série suivante.",
    ],
    stepsEn: [
      "Face the bag in your stance, at hook distance.",
      "For the whole set, throw fast straight punches without stopping.",
      "Keep your elbows in, brace your core and breathe on every punch.",
      "Recover by walking around the bag before the next set.",
    ],
    muscles: [V.SHOULDERS, V.ABDOMINALS],
    equipment: V.OTHER,
    image: `${IMAGE_BASE}/Heavy_Bag_Thrust/1.jpg`,
  },
  {
    slug: "sf-heavy-bag-kicks",
    name: "Sac de frappe : low kicks et middle kicks",
    nameEn: "Heavy bag: low and body kicks",
    steps: [
      "En garde face au sac, à distance de jambe. Protégez vos tibias si vous débutez.",
      "Pivotez sur le pied d'appui, engagez la hanche et frappez avec le tibia, pas avec le pied.",
      "Alternez 5 coups de pied jambe arrière, 5 jambe avant, puis changez de hauteur.",
      "Gardez la main opposée en protection du visage pendant le coup de pied.",
    ],
    stepsEn: [
      "Stand in your stance at kicking distance from the bag. Protect your shins if you are a beginner.",
      "Pivot on the standing foot, drive the hip through and hit with the shin, not the foot.",
      "Alternate 5 rear-leg kicks and 5 lead-leg kicks, then change the height.",
      "Keep the opposite hand protecting your face during the kick.",
    ],
    muscles: [V.QUADRICEPS, V.GLUTES, V.OBLIQUES],
    equipment: V.OTHER,
  },
  {
    slug: "sf-heavy-bag-knees",
    name: "Genoux au sac (clinch)",
    nameEn: "Heavy bag: clinch knees",
    steps: [
      "Saisissez le haut du sac à deux mains comme une nuque en clinch, coudes serrés.",
      "Reculez une jambe, puis montez le genou en poussant les hanches vers l'avant.",
      "Alternez les deux jambes en restant sur la pointe du pied d'appui.",
      "Tirez le sac vers vous à chaque genou.",
    ],
    stepsEn: [
      "Grab the top of the bag with both hands as you would a neck in the clinch, elbows tight.",
      "Step one leg back, then drive the knee up while pushing your hips forward.",
      "Alternate legs, staying on the ball of the standing foot.",
      "Pull the bag towards you on every knee.",
    ],
    muscles: [V.HIP_FLEXOR, V.ABDOMINALS, V.GLUTES],
    equipment: V.OTHER,
  },
  {
    slug: "sf-ground-and-pound",
    name: "Ground and pound au sac",
    nameEn: "Heavy bag ground and pound",
    steps: [
      "Posez un sac de frappe au sol et placez-vous à cheval dessus, en position montée.",
      "Enchaînez directs et coups de marteau en gardant les hanches lourdes sur le sac.",
      "Toutes les 20 secondes, changez de position : montée, contrôle latéral, genou sur le ventre.",
      "Gardez le dos droit et les abdominaux gainés.",
    ],
    stepsEn: [
      "Lay a heavy bag on the floor and sit on it in full mount.",
      "Throw straight punches and hammer fists while keeping your hips heavy on the bag.",
      "Every 20 seconds, switch position: mount, side control, knee on belly.",
      "Keep your back straight and your core braced.",
    ],
    muscles: [V.SHOULDERS, V.ABDOMINALS, V.FULL_BODY],
    equipment: V.OTHER,
  },
  {
    slug: "sf-sprawl",
    name: "Sprawl",
    nameEn: "Sprawl",
    steps: [
      "Debout en garde, genoux fléchis.",
      "Jetez les jambes en arrière et écrasez les hanches vers le sol, mains au sol, poitrine haute.",
      "Tournez légèrement une hanche vers le sol comme pour défendre une entrée en jambes.",
      "Ramenez les pieds sous vous et revenez en garde le plus vite possible.",
    ],
    stepsEn: [
      "Stand in your stance with knees bent.",
      "Shoot your legs back and drive your hips to the floor, hands on the ground, chest up.",
      "Turn one hip slightly towards the floor as if defending a takedown.",
      "Bring your feet back under you and return to your stance as fast as possible.",
    ],
    muscles: [V.FULL_BODY, V.HIP_FLEXOR],
    equipment: V.BODY_ONLY,
  },
  {
    slug: "sf-penetration-step",
    name: "Pas de pénétration (entrée en jambes)",
    nameEn: "Penetration step (takedown entry)",
    steps: [
      "En garde de lutte, dos droit, tête haute.",
      "Changez de niveau en fléchissant les jambes, sans pencher le buste.",
      "Avancez la jambe avant, posez le genou au sol et ramenez aussitôt la jambe arrière devant.",
      "Relevez-vous en poussant sur la jambe avant et alternez les côtés.",
    ],
    stepsEn: [
      "Get into a wrestling stance, back straight, head up.",
      "Change levels by bending your legs, without leaning your chest forward.",
      "Step the lead leg forward, drop the knee to the floor and immediately bring the rear leg in front.",
      "Drive up on the lead leg and alternate sides.",
    ],
    muscles: [V.QUADRICEPS, V.GLUTES],
    equipment: V.BODY_ONLY,
  },
  {
    slug: "sf-hip-escape",
    name: "Crevette (hip escape)",
    nameEn: "Hip escape (shrimp)",
    steps: [
      "Allongé sur le dos, genoux fléchis, pieds à plat, mains devant le visage.",
      "Tournez-vous sur un flanc, poussez sur le pied et reculez les hanches le plus loin possible.",
      "Tendez les bras vers vos pieds comme pour repousser un adversaire.",
      "Revenez sur le dos et recommencez de l'autre côté.",
    ],
    stepsEn: [
      "Lie on your back, knees bent, feet flat, hands in front of your face.",
      "Turn onto one side, push off your foot and slide your hips back as far as possible.",
      "Reach your arms towards your feet as if pushing an opponent away.",
      "Come back onto your back and repeat on the other side.",
    ],
    muscles: [V.OBLIQUES, V.GLUTES, V.ABDOMINALS],
    equipment: V.BODY_ONLY,
  },
  {
    slug: "sf-technical-stand-up",
    name: "Relevé technique",
    nameEn: "Technical stand-up",
    steps: [
      "Assis, une jambe fléchie pied au sol, la main du côté opposé posée derrière vous.",
      "Gardez l'autre main devant le visage pour vous protéger.",
      "Soulevez les hanches en appui sur la main et le pied, puis passez la jambe tendue sous vous.",
      "Relevez-vous en garde, redescendez de la même façon et changez de côté.",
    ],
    stepsEn: [
      "Sit with one knee bent and foot on the floor, the opposite hand posted behind you.",
      "Keep the other hand in front of your face for protection.",
      "Lift your hips on the posted hand and foot, then swing the straight leg underneath you.",
      "Stand up into your stance, go back down the same way and switch sides.",
    ],
    muscles: [V.FULL_BODY, V.SHOULDERS],
    equipment: V.BODY_ONLY,
  },
  {
    slug: "sf-bridge-upa",
    name: "Pontage (upa)",
    nameEn: "Bridge and roll (upa)",
    steps: [
      "Allongé sur le dos, pieds à plat près des fessiers, coudes serrés.",
      "Poussez fort sur les pieds pour monter les hanches le plus haut possible.",
      "Au sommet, tournez sur une épaule en regardant par-dessus celle-ci.",
      "Redescendez en contrôle et alternez les côtés.",
    ],
    stepsEn: [
      "Lie on your back, feet flat close to your glutes, elbows tight.",
      "Push hard through your feet to raise your hips as high as possible.",
      "At the top, roll over one shoulder while looking over it.",
      "Come down under control and alternate sides.",
    ],
    muscles: [V.GLUTES, V.HAMSTRINGS],
    equipment: V.BODY_ONLY,
    image: `${IMAGE_BASE}/Butt_Lift_Bridge/1.jpg`,
  },
  {
    slug: "sf-burpee",
    name: "Burpee",
    nameEn: "Burpee",
    steps: [
      "Debout, pieds à la largeur des hanches.",
      "Posez les mains au sol et lancez les pieds en arrière pour arriver en planche.",
      "Descendez la poitrine au sol, repoussez, puis ramenez les pieds près des mains.",
      "Sautez bras tendus au-dessus de la tête et enchaînez.",
    ],
    stepsEn: [
      "Stand with feet hip-width apart.",
      "Put your hands on the floor and kick your feet back into a plank.",
      "Lower your chest to the floor, push up, then jump your feet back to your hands.",
      "Jump with arms overhead and go straight into the next rep.",
    ],
    muscles: [V.FULL_BODY],
    equipment: V.BODY_ONLY,
  },
  {
    slug: "sf-high-knees",
    name: "Montées de genoux",
    nameEn: "High knees",
    steps: [
      "Debout, buste droit, regard devant vous.",
      "Courez sur place en montant les genoux à hauteur des hanches.",
      "Restez sur l'avant des pieds et balancez les bras en rythme.",
      "Gardez les abdominaux gainés pendant toute la série.",
    ],
    stepsEn: [
      "Stand tall, looking straight ahead.",
      "Run in place, bringing your knees up to hip height.",
      "Stay on the balls of your feet and pump your arms in rhythm.",
      "Keep your core braced for the whole set.",
    ],
    muscles: [V.QUADRICEPS, V.HIP_FLEXOR, V.CALVES],
    equipment: V.BODY_ONLY,
  },
  {
    slug: "sf-dead-hang",
    name: "Suspension à la barre",
    nameEn: "Dead hang",
    steps: [
      "Saisissez une barre de traction en pronation, mains à la largeur des épaules.",
      "Suspendez-vous bras tendus, épaules légèrement engagées, pieds décollés du sol.",
      "Serrez la barre le plus fort possible et respirez calmement.",
      "Tenez la durée prévue. Pour progresser, suspendez-vous à une serviette ou à un kimono.",
    ],
    stepsEn: [
      "Grab a pull-up bar with an overhand grip, hands shoulder-width apart.",
      "Hang with straight arms, shoulders slightly engaged, feet off the floor.",
      "Squeeze the bar as hard as you can and breathe calmly.",
      "Hold for the planned time. To progress, hang from a towel or a gi.",
    ],
    muscles: [V.FOREARMS, V.LATS],
    equipment: V.PULLUP_BAR,
    image: `${IMAGE_BASE}/Pullups/0.jpg`,
  },
];

const CATALOGUE: Array<GeneratorInput & { slug: string }> = [
  {
    slug: "fitness-debutant",
    discipline: "fitness",
    level: "beginner",
    goal: "stay_fit",
    sessionsPerWeek: 3,
    sessionMinutes: 30,
    weeks: 4,
    equipment: "bodyweight",
  },
  {
    slug: "fitness-prise-de-muscle",
    discipline: "fitness",
    level: "advanced",
    goal: "build_muscle",
    sessionsPerWeek: 4,
    sessionMinutes: 60,
    weeks: 8,
    equipment: "gym",
  },
  {
    slug: "fitness-perte-de-poids",
    discipline: "fitness",
    level: "intermediate",
    goal: "lose_weight",
    sessionsPerWeek: 3,
    sessionMinutes: 45,
    weeks: 6,
    equipment: "home",
  },
  {
    slug: "boxe-debutant",
    discipline: "boxing",
    level: "beginner",
    goal: "stay_fit",
    sessionsPerWeek: 3,
    sessionMinutes: 45,
    weeks: 4,
    equipment: "home",
  },
  {
    slug: "boxe-intermediaire",
    discipline: "boxing",
    level: "intermediate",
    goal: "improve_endurance",
    sessionsPerWeek: 4,
    sessionMinutes: 60,
    weeks: 8,
    equipment: "gym",
  },
  {
    slug: "boxe-thai-debutant",
    discipline: "muay_thai",
    level: "beginner",
    goal: "stay_fit",
    sessionsPerWeek: 3,
    sessionMinutes: 45,
    weeks: 4,
    equipment: "home",
  },
  {
    slug: "boxe-thai-intermediaire",
    discipline: "muay_thai",
    level: "intermediate",
    goal: "improve_endurance",
    sessionsPerWeek: 4,
    sessionMinutes: 60,
    weeks: 8,
    equipment: "gym",
  },
  {
    slug: "mma-debutant",
    discipline: "mma",
    level: "beginner",
    goal: "stay_fit",
    sessionsPerWeek: 3,
    sessionMinutes: 45,
    weeks: 4,
    equipment: "home",
  },
  {
    slug: "mma-competition",
    discipline: "mma",
    level: "advanced",
    goal: "competition",
    sessionsPerWeek: 5,
    sessionMinutes: 60,
    weeks: 8,
    equipment: "gym",
  },
  {
    slug: "grappling-debutant",
    discipline: "grappling",
    level: "beginner",
    goal: "stay_fit",
    sessionsPerWeek: 3,
    sessionMinutes: 45,
    weeks: 4,
    equipment: "home",
  },
  {
    slug: "grappling-force",
    discipline: "grappling",
    level: "intermediate",
    goal: "get_stronger",
    sessionsPerWeek: 4,
    sessionMinutes: 60,
    weeks: 8,
    equipment: "gym",
  },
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

async function seedDrills() {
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
    };
    const existing = await prisma.exercise.findUnique({ where: { slugEn: drill.slug }, select: { id: true } });
    const exercise = existing
      ? await prisma.exercise.update({ where: { id: existing.id }, data })
      : await prisma.exercise.create({ data: { ...data, slugEn: drill.slug, slug: drill.slug } });

    const rows = [
      { exerciseId: exercise.id, attributeNameId: typeName, attributeValueId: await valueId(typeName, V.CARDIO) },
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

  console.log("Combat drills:");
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
