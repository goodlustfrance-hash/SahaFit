/**
 * Technique drills of the combat disciplines, written for SahaFit.
 * They have no photo or video yet: the instructions carry the whole teaching.
 * Content written by SahaFit's development team, not yet reviewed by a certified coach.
 */
import { ExerciseAttributeValueEnum as V } from "@prisma/client";

import { TRX_DRILLS } from "./trx-drills";
import { MORE_TECHNIQUE_DRILLS } from "./technique-drills-more";
import { PILATES_DRILLS } from "./pilates-drills";

export interface Drill {
  slug: string;
  name: string;
  nameEn: string;
  steps: string[];
  stepsEn: string[];
  muscles: V[];
  equipment: V;
  image?: string;
  /** Exercise type attribute; conditioning drills default to CARDIO */
  type?: V;
}

const solo = (
  slug: string,
  name: string,
  nameEn: string,
  steps: string[],
  stepsEn: string[],
  muscles: V[],
  equipment: V = V.BODY_ONLY,
): Drill => ({
  slug,
  name,
  nameEn,
  steps,
  stepsEn,
  muscles,
  equipment,
});

const IMAGE_BASE = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises";

/** Conditioning and bag work */
export const CONDITIONING_DRILLS: Drill[] = [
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

/** Technique of the combat disciplines */
export const TECHNIQUE_DRILLS: Drill[] = [
  // ---------------------------------------------------------------- Boxing
  solo(
    "sf-boxing-stance-footwork",
    "Garde et déplacements de boxe",
    "Boxing stance and footwork",
    [
      "Pieds écartés de la largeur des épaules, pied avant pointé vers l'adversaire, pied arrière à 45°, talon arrière décollé.",
      "Mains hautes au niveau des pommettes, coudes rentrés, menton baissé, regard par-dessus les gants.",
      "Avancez : le pied avant part en premier, le pied arrière suit. Reculez : le pied arrière part, le pied avant suit. Les pieds ne se croisent jamais.",
      "Enchaînez avant, arrière, gauche, droite pendant tout le round, puis ajoutez un jab à chaque arrêt.",
    ],
    [
      "Feet shoulder-width apart, lead foot pointing at the opponent, rear foot at 45°, rear heel up.",
      "Hands high at cheekbone level, elbows in, chin down, eyes over the gloves.",
      "Step forward: lead foot moves first, rear foot follows. Step back: rear foot first, lead foot follows. Feet never cross.",
      "Move forward, back, left and right for the whole round, then add a jab at every stop.",
    ],
    [V.CALVES, V.QUADRICEPS],
  ),
  solo(
    "sf-jab",
    "Jab (direct du bras avant)",
    "Jab",
    [
      "En garde, poussez la main avant tout droit vers la cible en tournant le poing paume vers le sol au dernier moment.",
      "L'épaule avant monte pour protéger le menton, l'autre main reste collée à la joue.",
      "Faites un petit pas en avant avec le pied avant en même temps que le coup, puis ramenez la main sur le même chemin.",
      "Variez : jab simple, double jab, jab en reculant, jab au corps. Restez relâché, la vitesse vient du relâchement.",
    ],
    [
      "From your stance, push the lead hand straight at the target, turning the fist palm down at the last moment.",
      "The lead shoulder rises to cover the chin, the other hand stays glued to the cheek.",
      "Take a small step with the lead foot as you punch, then bring the hand back along the same line.",
      "Vary it: single jab, double jab, jab while retreating, jab to the body. Stay loose, speed comes from relaxation.",
    ],
    [V.SHOULDERS, V.TRICEPS],
  ),
  solo(
    "sf-cross",
    "Direct du bras arrière (cross)",
    "Cross (rear straight)",
    [
      "En garde, pivotez sur la pointe du pied arrière comme pour écraser un mégot : la hanche arrière tourne vers l'avant.",
      "Le poing arrière part en ligne droite depuis le menton, le bras se tend au moment de l'impact, paume vers le sol.",
      "L'épaule arrière vient protéger le menton, la main avant reste haute.",
      "Ramenez le poing sur le même chemin et revenez en garde. Cherchez la rotation de hanche avant la force du bras.",
    ],
    [
      "From your stance, pivot on the ball of the rear foot as if crushing a cigarette: the rear hip turns forward.",
      "The rear fist travels in a straight line from the chin, the arm extends at impact, palm down.",
      "The rear shoulder covers the chin, the lead hand stays high.",
      "Bring the fist back along the same path and return to your stance. Look for hip rotation before arm strength.",
    ],
    [V.SHOULDERS, V.OBLIQUES, V.TRICEPS],
  ),
  solo(
    "sf-lead-hook",
    "Crochet du bras avant",
    "Lead hook",
    [
      "En garde, transférez le poids sur la jambe avant puis pivotez sur la pointe du pied avant vers l'intérieur.",
      "Le coude monte à hauteur du poing, bras plié à 90°, et tout le côté avant du corps tourne d'un bloc : pied, hanche, épaule, poing.",
      "Frappez avec les phalanges, paume vers vous ou vers le sol selon votre confort, sans jamais tendre le bras.",
      "Revenez en garde par le même chemin. Enchaînez direct arrière puis crochet avant pour sentir le transfert de poids.",
    ],
    [
      "From your stance, shift your weight onto the lead leg then pivot inward on the ball of the lead foot.",
      "The elbow rises to fist height, arm bent at 90°, and the whole lead side turns as one block: foot, hip, shoulder, fist.",
      "Strike with the knuckles, palm facing you or the floor as you prefer, never straightening the arm.",
      "Return to your stance the same way. Chain cross then lead hook to feel the weight transfer.",
    ],
    [V.OBLIQUES, V.SHOULDERS],
  ),
  solo(
    "sf-rear-uppercut",
    "Uppercut du bras arrière",
    "Rear uppercut",
    [
      "En garde, fléchissez légèrement les jambes et baissez un peu l'épaule arrière, sans baisser la main.",
      "Poussez sur la jambe arrière et tournez la hanche vers l'avant : le poing remonte vers le menton de l'adversaire, paume vers vous.",
      "Le coude reste devant le corps, le trajet est court : le poing ne descend jamais sous la ceinture.",
      "Revenez en garde. Enchaînez crochet avant puis uppercut arrière au corps et à la tête.",
    ],
    [
      "From your stance, bend the legs slightly and dip the rear shoulder a little, without dropping the hand.",
      "Drive off the rear leg and turn the hip forward: the fist rises towards the opponent's chin, palm facing you.",
      "The elbow stays in front of the body, the path is short: the fist never drops below the belt.",
      "Return to your stance. Chain lead hook then rear uppercut to the body and to the head.",
    ],
    [V.SHOULDERS, V.BICEPS, V.OBLIQUES],
  ),
  solo(
    "sf-one-two",
    "Enchaînement 1-2 (jab, direct)",
    "One-two combination (jab, cross)",
    [
      "Jab de la main avant, puis, sans pause, direct de la main arrière avec rotation de la hanche.",
      "Le jab ouvre la garde et mesure la distance, le direct porte la puissance.",
      "Ramenez chaque main sur le même chemin : la main avant revient pendant que la main arrière part.",
      "Travaillez lentement d'abord, puis à vitesse réelle. Terminez chaque 1-2 par un petit pas de côté.",
    ],
    [
      "Jab with the lead hand, then, with no pause, cross with the rear hand and hip rotation.",
      "The jab opens the guard and sets the distance, the cross carries the power.",
      "Bring each hand back the same way: the lead hand returns while the rear hand fires.",
      "Work slowly first, then at real speed. Finish every one-two with a small step to the side.",
    ],
    [V.SHOULDERS, V.OBLIQUES],
  ),
  solo(
    "sf-one-two-three",
    "Enchaînement 1-2-3 (jab, direct, crochet)",
    "One-two-three (jab, cross, lead hook)",
    [
      "Jab, direct arrière, puis crochet avant : le direct arrière charge la jambe avant, le crochet la décharge.",
      "Gardez les pieds au sol pendant toute la série, seuls les pivots des pieds bougent.",
      "Les coups s'enchaînent sans temps mort, chaque main revient en garde pendant que l'autre frappe.",
      "Ajoutez une esquive ou un pas de retrait après le crochet pour sortir de la ligne.",
    ],
    [
      "Jab, cross, then lead hook: the cross loads the lead leg, the hook unloads it.",
      "Keep your feet on the floor during the whole series, only the foot pivots move.",
      "The punches flow with no dead time, each hand returns to guard while the other strikes.",
      "Add a slip or a step back after the hook to get off the line.",
    ],
    [V.SHOULDERS, V.OBLIQUES],
  ),
  solo(
    "sf-body-head-combo",
    "Direct au corps, crochet à la tête",
    "Body cross, head hook",
    [
      "Fléchissez les jambes pour descendre au niveau du corps, dos droit, mains hautes.",
      "Direct arrière au plexus : pivot du pied arrière, épaule arrière qui protège le menton.",
      "Remontez en poussant sur les jambes et enchaînez un crochet avant à la tête.",
      "Le changement de niveau se fait avec les jambes, jamais en penchant le buste.",
    ],
    [
      "Bend the legs to drop to body level, back straight, hands high.",
      "Cross to the solar plexus: rear foot pivots, rear shoulder covers the chin.",
      "Come back up by driving through the legs and chain a lead hook to the head.",
      "The level change comes from the legs, never from bending the torso.",
    ],
    [V.QUADRICEPS, V.OBLIQUES, V.SHOULDERS],
  ),
  solo(
    "sf-slip",
    "Esquive latérale (slip)",
    "Slip",
    [
      "En garde, imaginez un direct qui arrive vers votre visage.",
      "Fléchissez légèrement les genoux et déplacez la tête juste à côté de la ligne du coup, d'abord vers l'extérieur du bras avant, puis vers l'intérieur.",
      "Le mouvement vient des jambes et des hanches, les yeux restent sur la cible, les mains restent hautes.",
      "Revenez au centre et ripostez aussitôt : esquive à gauche, direct arrière ; esquive à droite, crochet avant.",
    ],
    [
      "From your stance, imagine a straight punch coming at your face.",
      "Bend the knees slightly and move your head just off the line of the punch, first to the outside of the lead arm, then to the inside.",
      "The movement comes from the legs and hips, eyes stay on the target, hands stay high.",
      "Come back to the centre and counter right away: slip left, cross; slip right, lead hook.",
    ],
    [V.QUADRICEPS, V.OBLIQUES],
  ),
  solo(
    "sf-roll-under",
    "Esquive rotative (roulé sous le crochet)",
    "Roll under the hook",
    [
      "En garde, imaginez un crochet qui arrive vers votre tempe.",
      "Fléchissez les jambes et dessinez un U avec la tête : descendez d'un côté, passez sous le coup, remontez de l'autre côté.",
      "Le dos reste droit, les mains restent collées au visage, les pieds ne bougent pas.",
      "Remontez en frappant : roulé sous le crochet avant, puis crochet avant ou direct arrière.",
    ],
    [
      "From your stance, imagine a hook coming at your temple.",
      "Bend the legs and draw a U with your head: dip on one side, pass under the punch, come up on the other side.",
      "The back stays straight, the hands stay glued to the face, the feet do not move.",
      "Come up punching: roll under the lead hook, then lead hook or cross.",
    ],
    [V.QUADRICEPS, V.GLUTES, V.ABDOMINALS],
  ),
  solo(
    "sf-parry-counter",
    "Parade et riposte",
    "Parry and counter",
    [
      "En garde, imaginez un jab adverse : tapez-le vers le bas ou vers l'extérieur avec la paume de votre main arrière, d'un geste court.",
      "La parade ne dépasse jamais la largeur du visage, la main revient immédiatement.",
      "Ripostez dans la foulée : parade main arrière puis jab, ou parade puis direct arrière.",
      "Alternez parade et riposte pendant tout le round, en gardant les pieds mobiles.",
    ],
    [
      "From your stance, imagine an incoming jab: tap it down or outward with the palm of your rear hand, in a short motion.",
      "The parry never goes wider than your face, the hand comes straight back.",
      "Counter right away: rear-hand parry then jab, or parry then cross.",
      "Alternate parry and counter for the whole round, keeping your feet moving.",
    ],
    [V.SHOULDERS, V.FOREARMS],
  ),
  solo(
    "sf-pivot-step",
    "Pivot et sortie d'angle",
    "Pivot and angle out",
    [
      "En garde, jab, puis pivotez de 45° à 90° sur la pointe du pied avant en balayant le pied arrière vers l'extérieur.",
      "Vous vous retrouvez sur le côté de l'adversaire imaginaire, hors de sa ligne de frappe.",
      "Ripostez depuis le nouvel angle : direct arrière ou crochet avant.",
      "Alternez pivot à gauche et pivot à droite, sans jamais croiser les pieds.",
    ],
    [
      "From your stance, jab, then pivot 45° to 90° on the ball of the lead foot while sweeping the rear foot outward.",
      "You end up on the side of the imaginary opponent, off their line of attack.",
      "Counter from the new angle: cross or lead hook.",
      "Alternate pivots to the left and to the right, never crossing your feet.",
    ],
    [V.CALVES, V.GLUTES],
  ),

  // ---------------------------------------------------------------- Muay Thai
  solo(
    "sf-teep",
    "Teep (coup de pied frontal repoussant)",
    "Teep (push kick)",
    [
      "En garde de boxe thaï, montez le genou de la jambe avant vers la poitrine, pied en flexion.",
      "Poussez les hanches vers l'avant et tendez la jambe : la plante du pied frappe le ventre ou la hanche de l'adversaire.",
      "Les bras contrebalancent : la main du même côté descend légèrement, l'autre reste haute.",
      "Ramenez le genou avant de reposer le pied. Alternez teep jambe avant et jambe arrière.",
    ],
    [
      "From your Muay Thai stance, raise the lead knee towards your chest, foot flexed.",
      "Drive the hips forward and extend the leg: the ball of the foot strikes the opponent's belly or hip.",
      "The arms counterbalance: the same-side hand drops slightly, the other stays high.",
      "Bring the knee back before setting the foot down. Alternate lead-leg and rear-leg teeps.",
    ],
    [V.HIP_FLEXOR, V.QUADRICEPS, V.GLUTES],
  ),
  solo(
    "sf-roundhouse-kick",
    "Coup de pied circulaire (middle kick)",
    "Roundhouse kick (body kick)",
    [
      "En garde, faites un petit pas en diagonale avec le pied avant, pointe tournée vers l'extérieur.",
      "Lancez la jambe arrière en arc de cercle en pivotant à 180° sur la pointe du pied d'appui, hanche qui passe devant.",
      "Frappez avec le tibia, jambe presque tendue, en visant les côtes. Le bras du même côté balance vers l'arrière, l'autre protège le visage.",
      "Laissez la jambe traverser puis revenez en garde. Changez de côté toutes les 10 répétitions.",
    ],
    [
      "From your stance, take a small diagonal step with the lead foot, toes turned outward.",
      "Swing the rear leg in an arc while pivoting 180° on the ball of the standing foot, hip driving through.",
      "Strike with the shin, leg almost straight, aiming at the ribs. The same-side arm swings back, the other protects the face.",
      "Let the leg travel through then return to your stance. Switch sides every 10 reps.",
    ],
    [V.GLUTES, V.OBLIQUES, V.QUADRICEPS, V.CALVES],
  ),
  solo(
    "sf-low-kick",
    "Low kick (coup de pied bas)",
    "Low kick",
    [
      "En garde, petit pas diagonal du pied avant, comme pour le middle kick.",
      "Lancez la jambe arrière vers le bas, en diagonale, pour frapper la cuisse de l'adversaire avec le tibia, juste au-dessus du genou.",
      "Pivotez sur le pied d'appui et engagez la hanche : le coup vient des hanches, pas du genou.",
      "Revenez en garde sans laisser tomber les mains. Enchaînez direct arrière puis low kick jambe arrière.",
    ],
    [
      "From your stance, small diagonal step with the lead foot, as for the body kick.",
      "Swing the rear leg downward and diagonally to hit the opponent's thigh with the shin, just above the knee.",
      "Pivot on the standing foot and drive the hip: the kick comes from the hips, not the knee.",
      "Return to your stance without dropping your hands. Chain cross then rear low kick.",
    ],
    [V.GLUTES, V.QUADRICEPS, V.OBLIQUES],
  ),
  solo(
    "sf-knee-strike",
    "Genou direct",
    "Straight knee",
    [
      "En garde, saisissez une nuque imaginaire à deux mains, coudes serrés.",
      "Montez le genou arrière en pointant vers la cible, pied en extension, et poussez les hanches vers l'avant.",
      "Le buste s'incline légèrement en arrière pour donner de la portée, les mains tirent la nuque vers le genou.",
      "Reposez le pied derrière et alternez les jambes. Avancez d'un pas entre chaque genou.",
    ],
    [
      "From your stance, grab an imaginary neck with both hands, elbows tight.",
      "Drive the rear knee up towards the target, foot pointed, and push the hips forward.",
      "The torso leans slightly back for reach, the hands pull the neck towards the knee.",
      "Set the foot down behind and alternate legs. Step forward between knees.",
    ],
    [V.HIP_FLEXOR, V.ABDOMINALS, V.GLUTES],
  ),
  solo(
    "sf-elbow-strike",
    "Coude horizontal",
    "Horizontal elbow",
    [
      "En garde, à courte distance, levez le coude arrière à hauteur du menton, main vers votre propre épaule.",
      "Pivotez sur le pied arrière et tournez la hanche : le coude traverse horizontalement devant vous.",
      "La pointe du coude frappe, l'autre main reste haute pour protéger le visage.",
      "Revenez en garde. Enchaînez coude avant puis coude arrière, puis reculez d'un pas.",
    ],
    [
      "From your stance, at close range, raise the rear elbow to chin height, hand towards your own shoulder.",
      "Pivot on the rear foot and turn the hip: the elbow cuts horizontally in front of you.",
      "The tip of the elbow strikes, the other hand stays high to protect the face.",
      "Return to your stance. Chain lead elbow then rear elbow, then step back.",
    ],
    [V.SHOULDERS, V.OBLIQUES],
  ),
  solo(
    "sf-kick-check",
    "Blocage de low kick (check)",
    "Leg check",
    [
      "En garde, imaginez un low kick qui arrive sur votre cuisse avant.",
      "Levez le genou avant vers l'extérieur, tibia vertical, pied en flexion, pour recevoir le coup sur le tibia.",
      "Le poids reste sur la jambe arrière, les mains restent hautes.",
      "Reposez le pied et ripostez : check puis direct arrière, ou check puis low kick.",
    ],
    [
      "From your stance, imagine a low kick coming at your lead thigh.",
      "Raise the lead knee outward, shin vertical, foot flexed, to take the kick on the shin.",
      "The weight stays on the rear leg, the hands stay high.",
      "Set the foot down and counter: check then cross, or check then low kick.",
    ],
    [V.HIP_FLEXOR, V.CALVES],
  ),
  solo(
    "sf-clinch-control",
    "Clinch : contrôle de la nuque et déséquilibre",
    "Clinch: neck control and off-balancing",
    [
      "Placez les deux mains sur une nuque imaginaire, une main sur l'autre, coudes serrés devant la poitrine.",
      "Tirez la nuque vers le bas en engageant le dos, tout en gardant le dos droit et les hanches sous vous.",
      "Faites un petit pas de côté et tirez en diagonale pour déséquilibrer, puis montez un genou.",
      "Changez de côté à chaque répétition. Ce travail se fait avec un sac ou un partenaire quand c'est possible.",
    ],
    [
      "Place both hands on an imaginary neck, one hand over the other, elbows tight in front of the chest.",
      "Pull the neck down by engaging the back, keeping your back straight and hips under you.",
      "Take a small step to the side and pull diagonally to off-balance, then drive a knee.",
      "Switch sides on every rep. Do this on a bag or with a partner whenever possible.",
    ],
    [V.LATS, V.BICEPS, V.ABDOMINALS],
  ),

  // ---------------------------------------------------------------- Wrestling & MMA
  solo(
    "sf-level-change",
    "Changement de niveau",
    "Level change",
    [
      "En garde de lutte ou de MMA, pieds écartés, mains devant vous.",
      "Fléchissez les genoux et descendez les hanches tout droit, dos plat, tête haute, comme pour vous asseoir.",
      "Vos mains descendent à hauteur des cuisses de l'adversaire sans que le buste ne se penche.",
      "Remontez en poussant sur les jambes. Ajoutez une feinte de direct avant chaque descente.",
    ],
    [
      "In a wrestling or MMA stance, feet apart, hands in front of you.",
      "Bend the knees and drop the hips straight down, back flat, head up, as if sitting down.",
      "Your hands drop to the opponent's thigh height without the torso leaning forward.",
      "Come back up by driving through the legs. Add a jab feint before each drop.",
    ],
    [V.QUADRICEPS, V.GLUTES],
  ),
  solo(
    "sf-double-leg",
    "Double leg (amenée au sol à deux jambes)",
    "Double leg takedown",
    [
      "Changez de niveau, puis avancez le pied avant entre les pieds de l'adversaire imaginaire, genou qui touche le sol.",
      "Vos deux bras entourent l'arrière des cuisses, la tête est collée sur le côté de la hanche, oreille contre le corps, dos plat.",
      "Ramenez le pied arrière devant, relevez-vous en poussant avec les jambes et conduisez vers l'avant et sur le côté.",
      "Revenez en garde et recommencez de l'autre côté. Cherchez la vitesse d'entrée, pas la force des bras.",
    ],
    [
      "Change levels, then step the lead foot between the imaginary opponent's feet, knee touching the floor.",
      "Both arms wrap behind the thighs, the head is tight against the side of the hip, ear on the body, back flat.",
      "Bring the rear foot forward, stand up by driving through the legs and steer forward and to the side.",
      "Return to your stance and repeat on the other side. Look for entry speed, not arm strength.",
    ],
    [V.QUADRICEPS, V.GLUTES, V.BACK],
  ),
  solo(
    "sf-single-leg",
    "Single leg (amenée au sol sur une jambe)",
    "Single leg takedown",
    [
      "Changez de niveau et avancez le pied avant à l'extérieur du pied avant de l'adversaire imaginaire.",
      "Saisissez sa jambe avant à deux mains derrière le genou, tête collée à l'intérieur de sa hanche, dos droit.",
      "Relevez-vous en serrant la jambe contre votre poitrine, puis faites-la pivoter vers l'extérieur ou courez vers l'avant.",
      "Reposez, revenez en garde et changez de côté à chaque série.",
    ],
    [
      "Change levels and step the lead foot to the outside of the imaginary opponent's lead foot.",
      "Grab their lead leg with both hands behind the knee, head tight to the inside of their hip, back straight.",
      "Stand up squeezing the leg to your chest, then turn it outward or run forward.",
      "Set down, return to your stance and switch sides every set.",
    ],
    [V.QUADRICEPS, V.GLUTES, V.BICEPS],
  ),
  solo(
    "sf-sit-out",
    "Sit-out (sortie de position à quatre pattes)",
    "Sit-out",
    [
      "À quatre pattes, mains sous les épaules, genoux sous les hanches, orteils au sol.",
      "Passez une jambe sous le corps vers l'avant et asseyez-vous sur le côté, en tendant la jambe devant vous.",
      "Le bras du côté de la jambe tendue se lève comme pour dégager un bras adverse, l'autre main reste au sol.",
      "Revenez à quatre pattes et faites la même chose de l'autre côté. Enchaînez de plus en plus vite.",
    ],
    [
      "On all fours, hands under the shoulders, knees under the hips, toes on the floor.",
      "Shoot one leg under your body to the front and sit out to the side, leg extended in front of you.",
      "The arm on the side of the extended leg lifts as if clearing an opponent's arm, the other hand stays on the floor.",
      "Return to all fours and do the same on the other side. Chain faster and faster.",
    ],
    [V.ABDOMINALS, V.SHOULDERS, V.HIP_FLEXOR],
  ),
  solo(
    "sf-guard-retention",
    "Rétention de garde (solo)",
    "Guard retention (solo)",
    [
      "Allongé sur le dos, jambes fléchies et genoux vers la poitrine, mains devant le visage.",
      "Imaginez un adversaire qui tente de passer sur votre gauche : tournez sur l'épaule gauche, ramenez le genou gauche devant vous et cadrez avec les bras.",
      "Faites une crevette pour recréer la distance, puis remettez vos pieds sur ses hanches imaginaires.",
      "Alternez les côtés pendant tout le round, sans jamais laisser les genoux s'éloigner de la poitrine.",
    ],
    [
      "Lie on your back, legs bent and knees towards the chest, hands in front of the face.",
      "Imagine an opponent trying to pass on your left: turn onto the left shoulder, bring the left knee in front of you and frame with the arms.",
      "Hip escape to recreate the distance, then put your feet back on their imaginary hips.",
      "Alternate sides for the whole round, never letting the knees drift away from the chest.",
    ],
    [V.ABDOMINALS, V.HIP_FLEXOR, V.OBLIQUES],
  ),
  solo(
    "sf-granby-roll",
    "Roulade Granby",
    "Granby roll",
    [
      "Assis, jambes fléchies, posez une main au sol derrière vous et l'autre devant.",
      "Rentrez le menton et roulez sur le haut du dos et l'épaule, en diagonale, jambes repliées.",
      "Terminez sur les genoux ou en garde, face à l'endroit d'où vous venez.",
      "Commencez lentement, sur un tapis, en roulant sur l'épaule et jamais sur la nuque.",
    ],
    [
      "Sit with legs bent, one hand on the floor behind you and the other in front.",
      "Tuck the chin and roll over the upper back and shoulder, diagonally, legs tucked.",
      "Finish on your knees or in guard, facing where you came from.",
      "Start slowly, on a mat, rolling over the shoulder and never over the neck.",
    ],
    [V.BACK, V.ABDOMINALS],
  ),
  solo(
    "sf-knee-slide-pass",
    "Passage de garde knee slide (solo)",
    "Knee slide pass (solo)",
    [
      "À genoux face à une garde imaginaire, une main sur son col, l'autre sur son genou.",
      "Faites glisser un genou en diagonale à travers ses jambes vers le sol, tibia collé au tapis.",
      "Votre jambe arrière se tend vers l'extérieur, le buste reste bas et lourd, l'épaule dans son visage imaginaire.",
      "Terminez en contrôle latéral, hanches basses. Revenez à genoux et changez de côté.",
    ],
    [
      "On your knees facing an imaginary guard, one hand on their collar, the other on their knee.",
      "Slide one knee diagonally across their legs to the floor, shin glued to the mat.",
      "Your rear leg extends outward, the torso stays low and heavy, shoulder in their imaginary face.",
      "Finish in side control, hips low. Return to your knees and switch sides.",
    ],
    [V.HIP_FLEXOR, V.ADDUCTORS, V.ABDOMINALS],
  ),
  solo(
    "sf-guard-pull-and-sweep",
    "Balayage de la garde fermée (solo)",
    "Closed guard hip bump sweep (solo)",
    [
      "Allongé sur le dos, jambes croisées autour d'une taille imaginaire (garde fermée).",
      "Redressez-vous sur une main posée derrière vous, l'autre main passe par-dessus une épaule adverse imaginaire.",
      "Montez les hanches vers le plafond en pivotant sur la main d'appui, comme pour un pont sur le côté.",
      "Terminez en position montée, à genoux. Revenez sur le dos et changez de côté.",
    ],
    [
      "Lie on your back, legs crossed around an imaginary waist (closed guard).",
      "Sit up onto one hand posted behind you, the other hand goes over an imaginary opponent's shoulder.",
      "Drive the hips up towards the ceiling, pivoting on the posted hand, like a bridge to the side.",
      "Finish in mount, on your knees. Return to your back and switch sides.",
    ],
    [V.GLUTES, V.ABDOMINALS, V.SHOULDERS],
  ),
  solo(
    "sf-wall-sit-hip-drive",
    "Poussée de hanches contre le mur (position montée)",
    "Wall hip drive (mount pressure)",
    [
      "Placez-vous à genoux face à un mur, orteils au sol, poitrine à 30 cm du mur.",
      "Poussez les hanches vers l'avant jusqu'à ce qu'elles touchent le mur, en contractant les fessiers et en gardant le dos droit.",
      "Tenez 2 secondes, revenez, recommencez. Les mains restent hautes, comme pour cadrer un adversaire.",
      "Ce mouvement enseigne la pression de hanches en position montée et en contrôle latéral.",
    ],
    [
      "Kneel facing a wall, toes on the floor, chest 30 cm from the wall.",
      "Drive the hips forward until they touch the wall, squeezing the glutes and keeping the back straight.",
      "Hold 2 seconds, come back, repeat. The hands stay high, as if framing an opponent.",
      "This movement teaches hip pressure in mount and side control.",
    ],
    [V.GLUTES, V.HIP_FLEXOR],
    V.WALL,
  ),
  solo(
    "sf-strike-to-takedown",
    "Frappe puis entrée en lutte (MMA)",
    "Strike to takedown entry (MMA)",
    [
      "En garde de MMA, jab, direct arrière, puis changez de niveau pendant que la main arrière revient.",
      "Entrez en double leg ou en single leg sur l'adversaire imaginaire, tête haute, dos plat.",
      "Relevez-vous, revenez en garde et sortez de la ligne d'un pas de côté.",
      "Alternez : frappe puis lutte, puis feinte de lutte suivie d'un crochet quand l'adversaire baisse les mains.",
    ],
    [
      "In an MMA stance, jab, cross, then change levels while the rear hand returns.",
      "Shoot a double leg or single leg on the imaginary opponent, head up, back flat.",
      "Stand up, return to your stance and step off the line to the side.",
      "Alternate: strikes then wrestling, then a wrestling feint followed by a hook when the opponent drops their hands.",
    ],
    [V.FULL_BODY],
  ),
  solo(
    "sf-get-up-and-strike",
    "Relevé technique puis frappe (MMA)",
    "Technical stand-up to strikes (MMA)",
    [
      "Assis au sol comme après une chute, une main en protection du visage.",
      "Faites un relevé technique : hanches soulevées sur une main et un pied, jambe libre qui passe sous vous.",
      "Dès que vous êtes debout, enchaînez 1-2 et un pas de retrait.",
      "Redescendez en contrôle et recommencez de l'autre côté.",
    ],
    [
      "Sit on the floor as after a fall, one hand protecting the face.",
      "Do a technical stand-up: hips lifted on one hand and one foot, free leg swinging underneath you.",
      "As soon as you are standing, chain a one-two and a step back.",
      "Go back down under control and repeat on the other side.",
    ],
    [V.FULL_BODY, V.SHOULDERS],
  ),
];

export const ALL_DRILLS: Drill[] = [
  ...CONDITIONING_DRILLS,
  ...TECHNIQUE_DRILLS,
  ...MORE_TECHNIQUE_DRILLS,
  ...TRX_DRILLS,
  ...PILATES_DRILLS,
];
