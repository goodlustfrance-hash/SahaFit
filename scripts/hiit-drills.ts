/**
 * Moves of the Cardio HIIT / Tabata module that the open dataset lacks (or only has in a different form: its Star_Jump is a squat
 * jump, its Single_Leg_Butt_Kick a jump, its Lateral_Bound a long bound, and it only has a one-arm kettlebell swing).
 * Seeded ONLY by scripts/seed-hiit-drills.ts. They go live without a video: a video is added after a review of its title,
 * description and length (`pnpm run videos:find`, then videos.json and `pnpm run videos:sync`), never from a title match alone.
 * Content written by SahaFit's development team, not yet reviewed by a certified coach.
 */
import { ExerciseAttributeValueEnum as V } from "@prisma/client";

import type { Drill } from "./technique-drills";

export const HIIT_DRILLS: Drill[] = [
  {
    slug: "sf-jumping-jacks",
    name: "Jumping jacks (sauts écartés)",
    nameEn: "Jumping jacks",
    steps: [
      "Debout, pieds joints, bras le long du corps.",
      "Sautez en écartant les pieds un peu plus large que les épaules et montez les bras au-dessus de la tête.",
      "Sautez à nouveau pour revenir pieds joints, bras le long du corps.",
      "Atterrissez souplement sur l'avant des pieds, genoux légèrement fléchis, et gardez un rythme régulier.",
    ],
    stepsEn: [
      "Stand with feet together, arms by your sides.",
      "Jump your feet out a little wider than your shoulders while raising your arms overhead.",
      "Jump back to feet together, arms by your sides.",
      "Land softly on the balls of your feet, knees slightly bent, and keep a steady rhythm.",
    ],
    muscles: [V.CALVES, V.QUADRICEPS, V.SHOULDERS],
    equipment: V.BODY_ONLY,
    type: V.CARDIO,
  },
  {
    slug: "sf-step-jacks",
    name: "Jumping jacks sans saut (pas écartés)",
    nameEn: "Step jacks",
    steps: [
      "Debout, pieds joints, bras le long du corps.",
      "Posez le pied droit sur le côté en montant les bras au-dessus de la tête.",
      "Ramenez le pied et les bras, puis faites la même chose à gauche.",
      "Aucun saut : un pied reste toujours au sol. Allez vite, mais sans taper des pieds.",
    ],
    stepsEn: [
      "Stand with feet together, arms by your sides.",
      "Step your right foot out to the side while raising your arms overhead.",
      "Bring the foot and the arms back, then do the same to the left.",
      "No jumping: one foot always stays on the floor. Go fast, but without stomping.",
    ],
    muscles: [V.CALVES, V.QUADRICEPS, V.SHOULDERS],
    equipment: V.BODY_ONLY,
    type: V.CARDIO,
  },
  {
    slug: "sf-plank-jacks",
    name: "Plank jacks (sauts écartés en planche)",
    nameEn: "Plank jacks",
    steps: [
      "En planche haute : mains sous les épaules, corps aligné de la tête aux talons, pieds joints.",
      "Sautez pour écarter les pieds, puis sautez pour les rapprocher, comme un jumping jack.",
      "Gardez les hanches à hauteur des épaules : elles ne montent pas et ne s'affaissent pas.",
      "Serrez les abdominaux et les fessiers pendant toute la série.",
    ],
    stepsEn: [
      "Get into a high plank: hands under your shoulders, body straight from head to heels, feet together.",
      "Jump your feet apart, then jump them back together, like a jumping jack.",
      "Keep your hips level with your shoulders: they neither rise nor sag.",
      "Brace your abs and glutes for the whole set.",
    ],
    muscles: [V.ABDOMINALS, V.SHOULDERS],
    equipment: V.BODY_ONLY,
    type: V.CARDIO,
  },
  {
    slug: "sf-skaters",
    name: "Patineur (skaters)",
    nameEn: "Skaters",
    steps: [
      "Debout, genoux fléchis, buste légèrement penché en avant.",
      "Bondissez sur le côté droit et réceptionnez-vous sur le pied droit, genou fléchi.",
      "Croisez la jambe gauche derrière vous sans la poser (ou en effleurant le sol) et balancez les bras comme un patineur.",
      "Repoussez aussitôt vers la gauche. Amortissez chaque réception, genou dans l'axe du pied.",
    ],
    stepsEn: [
      "Stand with knees bent, chest slightly forward.",
      "Leap to the right and land on your right foot, knee bent.",
      "Swing your left leg behind you without putting it down (or just touching the floor) and swing your arms like a speed skater.",
      "Push off straight away to the left. Absorb every landing, knee in line with the foot.",
    ],
    muscles: [V.GLUTES, V.QUADRICEPS, V.ADDUCTORS],
    equipment: V.BODY_ONLY,
    type: V.PLYOMETRICS,
  },
  {
    slug: "sf-butt-kicks",
    name: "Talons-fesses",
    nameEn: "Butt kicks",
    steps: [
      "Debout, buste droit, bras fléchis le long du corps.",
      "Courez sur place en ramenant les talons vers les fessiers.",
      "Restez sur l'avant des pieds, genoux pointés vers le sol, et balancez les bras en rythme.",
      "Gardez le buste droit et les abdominaux gainés pendant toute la série.",
    ],
    stepsEn: [
      "Stand tall, arms bent by your sides.",
      "Jog in place, bringing your heels up toward your glutes.",
      "Stay on the balls of your feet, knees pointing down, and pump your arms in rhythm.",
      "Keep your chest up and your core braced for the whole set.",
    ],
    muscles: [V.HAMSTRINGS, V.CALVES, V.QUADRICEPS],
    equipment: V.BODY_ONLY,
    type: V.CARDIO,
  },
  {
    slug: "sf-squat-thrust",
    name: "Squat thrust (burpee simplifié)",
    nameEn: "Squat thrust",
    steps: [
      "Debout, pieds à la largeur des hanches.",
      "Fléchissez les jambes et posez les mains au sol devant les pieds.",
      "Lancez les pieds en arrière pour arriver en planche, corps bien aligné.",
      "Ramenez les pieds près des mains d'un saut, puis redressez-vous complètement. Pas de pompe ni de saut en haut.",
    ],
    stepsEn: [
      "Stand with feet hip-width apart.",
      "Bend your legs and put your hands on the floor in front of your feet.",
      "Jump your feet back into a plank, body in a straight line.",
      "Jump your feet back to your hands, then stand all the way up. No push-up and no jump at the top.",
    ],
    muscles: [V.FULL_BODY],
    equipment: V.BODY_ONLY,
    type: V.CARDIO,
  },
  {
    slug: "sf-step-back-burpee",
    name: "Burpee sans saut",
    nameEn: "Step-back burpee",
    steps: [
      "Debout, pieds à la largeur des hanches.",
      "Fléchissez les jambes et posez les mains au sol devant les pieds.",
      "Reculez un pied puis l'autre pour arriver en planche, corps aligné.",
      "Ramenez un pied puis l'autre près des mains et redressez-vous en montant les bras. Aucun saut.",
    ],
    stepsEn: [
      "Stand with feet hip-width apart.",
      "Bend your legs and put your hands on the floor in front of your feet.",
      "Step one foot back, then the other, into a plank, body in a straight line.",
      "Step one foot, then the other, back to your hands and stand up, reaching your arms overhead. No jumping.",
    ],
    muscles: [V.FULL_BODY],
    equipment: V.BODY_ONLY,
    type: V.CARDIO,
  },
  {
    slug: "sf-standing-knee-drive",
    name: "Genou-poitrine debout",
    nameEn: "Standing knee drive",
    steps: [
      "Debout, pieds à la largeur des hanches, bras tendus au-dessus de la tête.",
      "Montez le genou droit vers la poitrine en ramenant les mains vers le genou, comme un crunch debout.",
      "Reposez le pied, remontez les bras, puis faites la même chose avec le genou gauche.",
      "Aucun saut : gardez le buste gainé et accélérez le rythme sans taper des pieds.",
    ],
    stepsEn: [
      "Stand with feet hip-width apart, arms straight overhead.",
      "Drive your right knee up toward your chest while pulling your hands down to the knee, like a standing crunch.",
      "Put the foot down, raise your arms again, then do the same with the left knee.",
      "No jumping: keep your core braced and pick up the pace without stomping.",
    ],
    muscles: [V.ABDOMINALS, V.HIP_FLEXOR],
    equipment: V.BODY_ONLY,
    type: V.CARDIO,
  },
  {
    slug: "sf-kettlebell-swing",
    name: "Swing à deux mains au kettlebell",
    nameEn: "Two-hand kettlebell swing",
    steps: [
      "Kettlebell au sol devant vous, pieds un peu plus larges que les hanches. Saisissez la poignée à deux mains, dos plat.",
      "Lancez le kettlebell entre les jambes en poussant les hanches vers l'arrière, genoux légèrement fléchis.",
      "Tendez les hanches d'un coup en serrant les fessiers : le kettlebell monte jusqu'à hauteur de poitrine, bras relâchés.",
      "Laissez-le redescendre entre les jambes et enchaînez. La force vient des hanches, pas des bras.",
      "À la fin, ramenez-le entre les jambes et posez-le devant vous, dos toujours plat.",
    ],
    stepsEn: [
      "Kettlebell on the floor in front of you, feet a little wider than your hips. Grab the handle with both hands, back flat.",
      "Hike the kettlebell between your legs, pushing your hips back with knees slightly bent.",
      "Snap your hips forward and squeeze your glutes: the kettlebell rises to chest height, arms relaxed.",
      "Let it swing back between your legs and go straight into the next rep. The power comes from the hips, not the arms.",
      "To finish, guide it back between your legs and set it down in front of you, back still flat.",
    ],
    muscles: [V.GLUTES, V.HAMSTRINGS, V.BACK],
    equipment: V.KETTLEBELLS,
    // Same family as One-Arm_Kettlebell_Swings of the dataset (STRENGTH): a hip hinge under load, not a jump or a run
    type: V.STRENGTH,
  },
];
