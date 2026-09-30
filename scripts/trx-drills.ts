/** Suspension-strap (TRX) exercises: the strap is anchored above head height, the body angle sets the difficulty. */
import { ExerciseAttributeValueEnum as V } from "@prisma/client";

import type { Drill } from "./technique-drills";

const IMAGE_BASE = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises";

/**
 * Photos of the open dataset that show the same movement with suspension straps (start or finish position). The seed
 * only fills an empty picture: a photo set in Admin → Exercices is kept.
 */
const TRX_IMAGES: Record<string, string> = {
  "sf-trx-row": `${IMAGE_BASE}/Suspended_Row/0.jpg`,
  "sf-trx-chest-press": `${IMAGE_BASE}/Suspended_Push-Up/0.jpg`,
  "sf-trx-lunge": `${IMAGE_BASE}/Suspended_Split_Squat/1.jpg`,
  "sf-trx-pike": `${IMAGE_BASE}/Suspended_Reverse_Crunch/0.jpg`,
  "sf-trx-fallout": `${IMAGE_BASE}/Suspended_Fallout/1.jpg`,
  "sf-trx-mountain-climber": `${IMAGE_BASE}/Suspended_Reverse_Crunch/1.jpg`,
};

const trx = (slug: string, name: string, nameEn: string, steps: string[], stepsEn: string[], muscles: V[]): Drill => ({
  slug,
  name,
  nameEn,
  steps,
  stepsEn,
  muscles,
  equipment: V.TRX,
  type: V.STRENGTH,
  image: TRX_IMAGES[slug],
});

export const TRX_DRILLS: Drill[] = [
  trx(
    "sf-trx-row",
    "Rowing aux sangles",
    "TRX row",
    [
      "Saisissez les poignées, bras tendus, corps droit incliné vers l'arrière, talons au sol.",
      "Tirez les poignées vers les côtes en serrant les omoplates, coudes le long du corps.",
      "Redescendez en contrôle sans casser la ligne du corps. Plus les pieds sont avancés, plus c'est dur.",
    ],
    [
      "Hold the handles, arms straight, body straight and leaning back, heels on the floor.",
      "Pull the handles to your ribs squeezing the shoulder blades, elbows close to the body.",
      "Lower under control without breaking the body line. The further forward the feet, the harder it is.",
    ],
    [V.BACK, V.BICEPS],
  ),
  trx(
    "sf-trx-chest-press",
    "Développé poitrine aux sangles",
    "TRX chest press",
    [
      "Dos aux sangles, poignées à hauteur de poitrine, corps droit incliné vers l'avant.",
      "Fléchissez les coudes pour descendre la poitrine entre les mains, comme une pompe.",
      "Repoussez jusqu'à bras tendus en gardant les abdominaux gainés.",
    ],
    [
      "Back to the anchor, handles at chest height, body straight and leaning forward.",
      "Bend the elbows to lower the chest between the hands, like a push-up.",
      "Push back to straight arms keeping the core braced.",
    ],
    [V.CHEST, V.TRICEPS, V.SHOULDERS],
  ),
  trx(
    "sf-trx-squat",
    "Squat assisté aux sangles",
    "TRX squat",
    [
      "Face aux sangles, poignées tenues devant vous, pieds largeur des épaules.",
      "Descendez en squat complet en vous aidant légèrement des sangles pour l'équilibre.",
      "Remontez en poussant sur les talons, sans tirer avec les bras.",
    ],
    [
      "Facing the anchor, handles held in front of you, feet shoulder-width apart.",
      "Sit into a full squat, using the straps lightly for balance.",
      "Stand back up by driving through the heels, without pulling with the arms.",
    ],
    [V.QUADRICEPS, V.GLUTES],
  ),
  trx(
    "sf-trx-pistol-squat",
    "Squat sur une jambe aux sangles",
    "TRX pistol squat",
    [
      "Face aux sangles, une jambe tendue devant vous, poignées tenues bras légèrement fléchis.",
      "Descendez sur la jambe d'appui le plus bas possible, genou dans l'axe du pied.",
      "Remontez en poussant sur le talon. Changez de jambe à chaque série.",
    ],
    [
      "Facing the anchor, one leg extended in front, handles held with arms slightly bent.",
      "Lower on the standing leg as far as possible, knee in line with the foot.",
      "Drive back up through the heel. Switch legs every set.",
    ],
    [V.QUADRICEPS, V.GLUTES],
  ),
  trx(
    "sf-trx-lunge",
    "Fente arrière, pied dans la sangle",
    "TRX suspended lunge",
    [
      "Dos aux sangles, un pied dans les deux poignées, l'autre au sol.",
      "Fléchissez la jambe d'appui et reculez le pied suspendu jusqu'à ce que le genou frôle le sol.",
      "Remontez en poussant sur la jambe avant, buste droit.",
    ],
    [
      "Back to the anchor, one foot in both foot cradles, the other on the floor.",
      "Bend the standing leg and drive the suspended foot back until the knee nearly touches the floor.",
      "Return by driving through the front leg, torso upright.",
    ],
    [V.QUADRICEPS, V.GLUTES],
  ),
  trx(
    "sf-trx-hamstring-curl",
    "Curl ischio-jambiers aux sangles",
    "TRX hamstring curl",
    [
      "Allongé sur le dos, talons dans les poignées, hanches décollées du sol.",
      "Ramenez les talons vers les fessiers en gardant les hanches hautes.",
      "Tendez les jambes lentement sans poser les hanches.",
    ],
    [
      "Lie on your back, heels in the foot cradles, hips off the floor.",
      "Pull the heels towards the glutes keeping the hips high.",
      "Extend the legs slowly without dropping the hips.",
    ],
    [V.HAMSTRINGS, V.GLUTES],
  ),
  trx(
    "sf-trx-pike",
    "Pike aux sangles",
    "TRX pike",
    [
      "En position de pompe, pieds dans les poignées, mains sous les épaules.",
      "Montez les hanches vers le plafond en gardant les jambes tendues, jusqu'à former un V inversé.",
      "Redescendez en planche sans creuser le dos.",
    ],
    [
      "In a push-up position, feet in the foot cradles, hands under the shoulders.",
      "Lift the hips towards the ceiling with straight legs until you form an inverted V.",
      "Lower back to a plank without arching the back.",
    ],
    [V.ABDOMINALS, V.SHOULDERS],
  ),
  trx(
    "sf-trx-fallout",
    "Fallout (gainage aux sangles)",
    "TRX fallout",
    [
      "À genoux ou debout face au sol, poignées tenues devant vous, corps droit.",
      "Laissez les bras avancer au-dessus de la tête en gardant les hanches et les abdominaux verrouillés.",
      "Ramenez les bras en contractant les abdominaux. Arrêtez avant que le dos ne se creuse.",
    ],
    [
      "Kneeling or standing facing the floor, handles held in front, body straight.",
      "Let the arms travel overhead keeping the hips and core locked.",
      "Bring the arms back by contracting the abs. Stop before the back arches.",
    ],
    [V.ABDOMINALS, V.LATS],
  ),
  trx(
    "sf-trx-mountain-climber",
    "Montées de genoux, pieds dans les sangles",
    "TRX mountain climber",
    [
      "En planche, pieds dans les poignées, mains sous les épaules.",
      "Ramenez un genou vers la poitrine puis l'autre, en alternance rapide.",
      "Gardez les hanches basses et stables pendant toute la série.",
    ],
    [
      "In a plank, feet in the foot cradles, hands under the shoulders.",
      "Drive one knee to the chest then the other, alternating quickly.",
      "Keep the hips low and stable for the whole set.",
    ],
    [V.ABDOMINALS, V.HIP_FLEXOR, V.SHOULDERS],
  ),
  trx(
    "sf-trx-y-fly",
    "Y-fly aux sangles",
    "TRX Y fly",
    [
      "Face aux sangles, corps incliné vers l'arrière, bras tendus devant vous.",
      "Levez les bras tendus en Y au-dessus de la tête en redressant le corps, paumes vers l'avant.",
      "Redescendez lentement. Épaules basses, sans hausser les trapèzes.",
    ],
    [
      "Facing the anchor, body leaning back, arms straight in front.",
      "Raise the straight arms into a Y overhead while the body straightens, palms forward.",
      "Lower slowly. Shoulders down, without shrugging.",
    ],
    [V.SHOULDERS, V.BACK],
  ),
  trx(
    "sf-trx-biceps-curl",
    "Curl biceps aux sangles",
    "TRX biceps curl",
    [
      "Face aux sangles, corps incliné vers l'arrière, paumes vers le haut, bras tendus.",
      "Fléchissez les coudes pour amener les poignées vers le front, coudes hauts et immobiles.",
      "Tendez les bras lentement sans laisser tomber les hanches.",
    ],
    [
      "Facing the anchor, body leaning back, palms up, arms straight.",
      "Bend the elbows to bring the handles towards the forehead, elbows high and still.",
      "Extend the arms slowly without dropping the hips.",
    ],
    [V.BICEPS],
  ),
  trx(
    "sf-trx-triceps-extension",
    "Extension triceps aux sangles",
    "TRX triceps extension",
    [
      "Dos aux sangles, corps incliné vers l'avant, mains au-dessus de la tête, coudes fléchis.",
      "Tendez les bras vers l'avant en gardant les coudes à hauteur des tempes.",
      "Refléchissez lentement. Le corps reste droit de la tête aux talons.",
    ],
    [
      "Back to the anchor, body leaning forward, hands overhead, elbows bent.",
      "Extend the arms forward keeping the elbows at temple height.",
      "Bend back slowly. The body stays straight from head to heels.",
    ],
    [V.TRICEPS],
  ),
];
