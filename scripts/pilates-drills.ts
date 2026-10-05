/**
 * Pilates mat moves of SahaFit (`sf-pilates-*`): the classical repertoire plus a few foundations taught in every
 * beginner class. Their level lives in src/features/pilates/model/pilates-moves.ts. They are part of ALL_DRILLS (so
 * `seed:programs` keeps every drill the generator uses) and can be seeded alone with scripts/seed-pilates.ts.
 * Each move has SahaFit's own drawing of its key position; a video is added after a review (data/free-exercise-db/
 * videos.json, keyed by the slug). Content written by SahaFit's development team, not yet reviewed by a certified
 * Pilates teacher.
 */
import { ExerciseAttributeValueEnum as V } from "@prisma/client";

import { SiteConfig } from "../src/shared/config/site-config";

import type { Drill } from "./technique-drills";

/**
 * Picture of every move: SahaFit's drawing of its key position (scripts/draw-pilates-moves.mjs), served by the site so
 * that the web app and the store apps read the same address. The seed only fills an empty picture.
 */
const moveImage = (slug: string) => `${SiteConfig.prodUrl}/images/pilates/moves/${slug}.webp`;

const move = (
  slug: `sf-pilates-${string}`,
  name: string,
  nameEn: string,
  steps: string[],
  stepsEn: string[],
  muscles: V[],
  type: V = V.STABILIZATION,
): Drill => ({ slug, name, nameEn, steps, stepsEn, muscles, equipment: V.BODY_ONLY, type, image: moveImage(slug) });

export const PILATES_DRILLS: Drill[] = [
  // Foundations
  move(
    "sf-pilates-breathing",
    "Respiration Pilates (respiration latérale)",
    "Pilates breathing (lateral breathing)",
    [
      "Allongé sur le dos, genoux fléchis, pieds à plat à largeur de hanches, mains posées sur les côtes.",
      "Inspirez par le nez en ouvrant les côtes sur les côtés et dans le dos, sans gonfler le ventre ni lever les épaules.",
      "Expirez longuement par la bouche en rentrant le nombril vers la colonne : c'est l'engagement du centre.",
      "Gardez ce léger engagement en respirant normalement : il accompagne tous les mouvements de Pilates.",
    ],
    [
      "Lie on your back, knees bent, feet flat hip-width apart, hands resting on your ribs.",
      "Breathe in through the nose, widening the ribs to the sides and into the back, without pushing the belly out or lifting the shoulders.",
      "Breathe out slowly through the mouth, drawing the navel towards the spine: this is how you engage your centre.",
      "Keep this light engagement while breathing normally: it goes with every Pilates movement.",
    ],
    [V.ABDOMINALS],
    V.STRETCHING,
  ),
  move(
    "sf-pilates-pelvic-curl",
    "Enroulé du bassin (pelvic curl)",
    "Pelvic curl",
    [
      "Allongé sur le dos, genoux fléchis, pieds à plat à largeur de hanches, bras le long du corps.",
      "En expirant, basculez le bassin pour plaquer le bas du dos, puis décollez la colonne du tapis vertèbre par vertèbre jusqu'aux omoplates.",
      "Inspirez en haut, genoux, hanches et épaules alignés, sans cambrer.",
      "En expirant, redescendez en déroulant la colonne du haut du dos jusqu'au bassin.",
    ],
    [
      "Lie on your back, knees bent, feet flat hip-width apart, arms by your sides.",
      "Breathing out, tilt the pelvis to press the lower back down, then peel the spine off the mat one vertebra at a time up to the shoulder blades.",
      "Breathe in at the top, knees, hips and shoulders in line, without arching.",
      "Breathing out, roll back down from the upper back to the pelvis.",
    ],
    [V.GLUTES, V.HAMSTRINGS, V.ABDOMINALS],
  ),
  move(
    "sf-pilates-chest-lift",
    "Relevé de buste (chest lift)",
    "Chest lift",
    [
      "Allongé sur le dos, genoux fléchis, pieds à plat, mains croisées derrière la tête, coudes ouverts.",
      "En expirant, enroulez la tête, la nuque puis le haut du dos jusqu'à la pointe des omoplates, le regard vers les genoux.",
      "Gardez le bassin immobile et le bas du dos posé : ce sont les abdominaux qui soulèvent, pas les bras.",
      "Inspirez en haut, puis redescendez lentement en expirant.",
    ],
    [
      "Lie on your back, knees bent, feet flat, hands clasped behind your head, elbows wide.",
      "Breathing out, curl the head, neck and upper back up to the tips of the shoulder blades, eyes on your knees.",
      "Keep the pelvis still and the lower back down: the abs do the lifting, not the arms.",
      "Breathe in at the top, then lower slowly as you breathe out.",
    ],
    [V.ABDOMINALS],
  ),
  move(
    "sf-pilates-toe-taps",
    "Toe taps en table",
    "Toe taps",
    [
      "Allongé sur le dos, jambes en table : genoux au-dessus des hanches, tibias parallèles au sol.",
      "Engagez le centre pour garder le bas du dos immobile sur le tapis.",
      "En expirant, descendez un pied pour effleurer le sol sans changer l'angle du genou, puis remontez en inspirant.",
      "Alternez les jambes. Plus difficile : descendez les deux pieds ensemble.",
    ],
    [
      "Lie on your back with your legs in tabletop: knees over the hips, shins parallel to the floor.",
      "Engage your centre so the lower back stays still on the mat.",
      "Breathing out, lower one foot to tap the floor without changing the knee angle, then bring it back up as you breathe in.",
      "Alternate legs. Harder: lower both feet together.",
    ],
    [V.ABDOMINALS, V.HIP_FLEXOR],
  ),

  // Classical mat, beginner
  move(
    "sf-pilates-hundred",
    "Le Cent (hundred)",
    "The Hundred",
    [
      "Allongé sur le dos, jambes en table (ou pieds au sol pour débuter), bras tendus le long du corps.",
      "Enroulez la tête et les épaules jusqu'à la pointe des omoplates, le regard vers le nombril.",
      "Battez des bras de haut en bas, petits mouvements énergiques, en inspirant sur 5 battements et en expirant sur 5.",
      "Faites 10 cycles (100 battements). Plus difficile : tendez les jambes en diagonale, sans cambrer.",
    ],
    [
      "Lie on your back, legs in tabletop (or feet on the floor to start), arms long by your sides.",
      "Curl the head and shoulders up to the tips of the shoulder blades, eyes on your navel.",
      "Pump the arms up and down with small, brisk movements, breathing in for 5 pumps and out for 5.",
      "Do 10 cycles (100 pumps). Harder: extend the legs on a diagonal, without arching.",
    ],
    [V.ABDOMINALS, V.HIP_FLEXOR],
  ),
  move(
    "sf-pilates-half-roll-back",
    "Demi-enroulé arrière (half roll back)",
    "Half roll back",
    [
      "Assis, genoux fléchis, pieds à plat, bras tendus devant vous à hauteur des épaules.",
      "En expirant, basculez le bassin et enroulez le bas du dos vers l'arrière jusqu'à mi-chemin, le dos en C.",
      "Inspirez en tenant la position, abdominaux engagés.",
      "En expirant, revenez assis en enroulant la colonne, puis grandissez-vous.",
    ],
    [
      "Sit with your knees bent, feet flat, arms straight in front of you at shoulder height.",
      "Breathing out, tilt the pelvis and roll the lower back down halfway, the spine in a C-curve.",
      "Breathe in holding the position, abs engaged.",
      "Breathing out, curl back up to sitting, then sit tall.",
    ],
    [V.ABDOMINALS],
  ),
  move(
    "sf-pilates-leg-circles",
    "Cercles d'une jambe (leg circles)",
    "Single leg circles",
    [
      "Allongé sur le dos, une jambe tendue vers le plafond, l'autre tendue au sol (ou genou fléchi), bras le long du corps.",
      "Dessinez un cercle avec la jambe levée : croisez vers l'autre côté, descendez, ouvrez et revenez en haut.",
      "Le bassin ne bouge pas : faites des cercles plus petits s'il roule d'un côté à l'autre.",
      "5 cercles dans un sens, 5 dans l'autre, puis changez de jambe.",
    ],
    [
      "Lie on your back, one leg straight up to the ceiling, the other straight on the floor (or knee bent), arms by your sides.",
      "Draw a circle with the raised leg: across the body, down, out and back up.",
      "The pelvis stays still: make the circles smaller if it rocks from side to side.",
      "5 circles one way, 5 the other way, then switch legs.",
    ],
    [V.HIP_FLEXOR, V.ABDOMINALS, V.ADDUCTORS],
  ),
  move(
    "sf-pilates-rolling-like-a-ball",
    "Rouler comme une balle (rolling like a ball)",
    "Rolling like a ball",
    [
      "Assis, genoux contre la poitrine, mains sur les tibias, pieds décollés : équilibre sur l'arrière du bassin, dos rond.",
      "En inspirant, roulez en arrière jusqu'aux omoplates, jamais sur la nuque, en gardant la boule serrée.",
      "En expirant, revenez en équilibre sans poser les pieds, grâce aux abdominaux et non à l'élan.",
      "Faites-le sur un tapis épais et évitez-le si vous avez mal au dos ou à la nuque.",
    ],
    [
      "Sit with your knees to your chest, hands on your shins, feet off the floor: balance just behind the sit bones, back rounded.",
      "Breathing in, roll back to the shoulder blades, never onto the neck, keeping the ball tight.",
      "Breathing out, roll back up to balance without putting the feet down, using the abs rather than momentum.",
      "Do it on a thick mat and skip it if your back or neck hurts.",
    ],
    [V.ABDOMINALS],
  ),
  move(
    "sf-pilates-single-leg-stretch",
    "Étirement d'une jambe (single leg stretch)",
    "Single leg stretch",
    [
      "Allongé sur le dos, tête et épaules enroulées, un genou ramené vers la poitrine, l'autre jambe tendue en diagonale.",
      "Main extérieure sur la cheville du genou plié, main intérieure sur le genou.",
      "Changez de jambe en expirant, en tendant bien la jambe qui part et en gardant le haut du corps immobile.",
      "Bas du dos posé tout du long : montez la jambe tendue plus haut s'il se décolle.",
    ],
    [
      "Lie on your back, head and shoulders curled up, one knee pulled to the chest, the other leg extended on a diagonal.",
      "Outside hand on the ankle of the bent leg, inside hand on its knee.",
      "Switch legs as you breathe out, reaching the straight leg long and keeping the upper body still.",
      "Keep the lower back down throughout: raise the straight leg higher if it lifts.",
    ],
    [V.ABDOMINALS, V.HIP_FLEXOR],
  ),
  move(
    "sf-pilates-spine-stretch-forward",
    "Étirement de la colonne vers l'avant (spine stretch forward)",
    "Spine stretch forward",
    [
      "Assis bien droit, jambes tendues un peu plus écartées que les hanches, pieds fléchis, bras tendus devant vous.",
      "En expirant, enroulez la tête puis la colonne vers l'avant, vertèbre par vertèbre, comme au-dessus d'un ballon.",
      "Le bassin reste vertical : c'est le dos qui s'arrondit, pas les hanches qui basculent.",
      "En inspirant, déroulez la colonne pour revenir assis, très grand. Genoux fléchis si l'arrière des cuisses tire.",
    ],
    [
      "Sit tall with your legs straight, a little wider than the hips, feet flexed, arms straight in front of you.",
      "Breathing out, curl the head then the spine forward, one vertebra at a time, as if over a ball.",
      "The pelvis stays upright: the back rounds, the hips do not tip forward.",
      "Breathing in, stack the spine back up to a tall sitting position. Bend the knees if the back of the thighs pulls.",
    ],
    [V.BACK, V.HAMSTRINGS],
    V.STRETCHING,
  ),
  move(
    "sf-pilates-saw",
    "La scie (saw)",
    "The saw",
    [
      "Assis, jambes tendues et écartées, pieds fléchis, bras tendus sur les côtés à hauteur des épaules.",
      "En inspirant, grandissez-vous et tournez le buste vers une jambe.",
      "En expirant, penchez-vous et amenez le petit doigt vers l'extérieur du pied opposé, comme pour le scier, l'autre bras en arrière.",
      "Revenez au centre en inspirant et alternez les côtés.",
    ],
    [
      "Sit with your legs straight and wide, feet flexed, arms out to the sides at shoulder height.",
      "Breathing in, sit tall and turn your upper body towards one leg.",
      "Breathing out, bend forward and reach the little finger past the outside of the opposite foot, as if sawing it off, the other arm reaching back.",
      "Come back to the centre as you breathe in and alternate sides.",
    ],
    [V.OBLIQUES, V.BACK, V.HAMSTRINGS],
    V.STRETCHING,
  ),
  move(
    "sf-pilates-spine-twist",
    "Rotation de la colonne (spine twist)",
    "Spine twist",
    [
      "Assis très droit, jambes tendues et serrées, pieds fléchis, bras tendus sur les côtés.",
      "En expirant, tournez le buste d'un côté en deux petites impulsions, le bassin reste face à l'avant.",
      "En inspirant, revenez au centre en vous grandissant encore.",
      "Alternez les côtés. Assis sur un coussin si le dos s'arrondit.",
    ],
    [
      "Sit very tall, legs straight and together, feet flexed, arms out to the sides.",
      "Breathing out, turn the upper body to one side in two small pulses, the pelvis still facing forward.",
      "Breathing in, come back to the centre, growing even taller.",
      "Alternate sides. Sit on a cushion if your back rounds.",
    ],
    [V.OBLIQUES, V.BACK],
  ),
  move(
    "sf-pilates-swan",
    "Le cygne (swan)",
    "Swan",
    [
      "Allongé sur le ventre, mains à plat sous les épaules, coudes près du corps, jambes serrées et allongées.",
      "En inspirant, allongez la nuque et soulevez la tête puis la poitrine en poussant doucement dans les mains.",
      "Gardez le pubis au sol et le ventre engagé : l'extension se répartit dans tout le dos, sans écraser les lombaires.",
      "En expirant, redescendez lentement. Montez seulement à hauteur des avant-bras pour débuter.",
    ],
    [
      "Lie on your front, hands flat under your shoulders, elbows close to the body, legs together and long.",
      "Breathing in, lengthen the neck and lift the head then the chest, pressing gently into the hands.",
      "Keep the pubic bone down and the belly engaged: spread the extension along the whole back without crunching the lower back.",
      "Breathing out, lower slowly. Only come up to forearm height to start.",
    ],
    [V.BACK, V.GLUTES],
  ),
  move(
    "sf-pilates-swimming",
    "La nage (swimming)",
    "Swimming",
    [
      "Allongé sur le ventre, bras tendus devant vous, jambes tendues, front au-dessus du tapis.",
      "Engagez le centre et décollez légèrement bras, jambes et poitrine du sol en allongeant tout le corps.",
      "Battez en alternant bras et jambe opposés, petits mouvements rapides, inspirez sur 5 battements et expirez sur 5.",
      "Gardez la nuque longue et ne cambrez pas : levez moins haut si le bas du dos se plaint.",
    ],
    [
      "Lie on your front, arms straight in front of you, legs straight, forehead just above the mat.",
      "Engage your centre and lift the arms, legs and chest slightly off the floor, reaching long through the whole body.",
      "Flutter opposite arm and leg with small, quick movements, breathing in for 5 counts and out for 5.",
      "Keep the neck long and do not arch: lift lower if your lower back complains.",
    ],
    [V.BACK, V.GLUTES, V.SHOULDERS],
  ),
  move(
    "sf-pilates-single-leg-kick",
    "Coups de pied d'une jambe (single leg kick)",
    "Single leg kick",
    [
      "Allongé sur le ventre, appuyé sur les avant-bras, coudes sous les épaules, poitrine ouverte, jambes tendues.",
      "Engagez le ventre pour soutenir le bas du dos et poussez le pubis vers le tapis.",
      "Pliez une jambe et donnez deux petits coups de talon vers la fesse, puis tendez-la et changez de jambe.",
      "Gardez les épaules basses et les cuisses posées pendant tout le mouvement.",
    ],
    [
      "Lie on your front, propped on your forearms, elbows under the shoulders, chest open, legs straight.",
      "Engage the belly to support the lower back and press the pubic bone into the mat.",
      "Bend one leg and kick the heel towards the glute twice, then straighten it and switch legs.",
      "Keep the shoulders down and the thighs on the mat the whole time.",
    ],
    [V.HAMSTRINGS, V.GLUTES, V.BACK],
  ),
  move(
    "sf-pilates-quadruped-reach",
    "Extension bras-jambe à quatre pattes (bird dog)",
    "Bird dog (quadruped opposite arm and leg)",
    [
      "À quatre pattes, mains sous les épaules, genoux sous les hanches, dos plat et nuque dans le prolongement.",
      "En expirant, tendez un bras devant vous et la jambe opposée derrière vous, à hauteur du dos.",
      "Le bassin reste parfaitement horizontal, comme si un verre d'eau était posé sur le bas du dos.",
      "Revenez en inspirant et alternez les côtés.",
    ],
    [
      "On all fours, hands under the shoulders, knees under the hips, back flat and neck in line.",
      "Breathing out, reach one arm forward and the opposite leg back, at the height of your back.",
      "The pelvis stays perfectly level, as if a glass of water sat on your lower back.",
      "Come back as you breathe in and alternate sides.",
    ],
    [V.BACK, V.GLUTES, V.ABDOMINALS],
  ),
  move(
    "sf-pilates-side-kick",
    "Série latérale : battements (side kick)",
    "Side kick",
    [
      "Allongé sur le côté, tête sur le bras, jambes tendues et légèrement avancées, hanches empilées.",
      "Soulevez la jambe du dessus à hauteur de hanche et engagez la taille pour que le buste ne bouge pas.",
      "Balancez-la vers l'avant en deux petites impulsions, puis allongez-la loin vers l'arrière sans cambrer.",
      "Faites toutes les répétitions puis changez de côté.",
    ],
    [
      "Lie on your side, head on your arm, legs straight and slightly forward, hips stacked.",
      "Lift the top leg to hip height and engage the waist so the upper body stays still.",
      "Swing it forward in two small pulses, then reach it long behind you without arching.",
      "Do all the reps, then switch sides.",
    ],
    [V.GLUTES, V.ABDUCTORS, V.HIP_FLEXOR],
  ),
  move(
    "sf-pilates-clam",
    "Coquillage (clam)",
    "Clam",
    [
      "Allongé sur le côté, tête sur le bras, genoux fléchis, talons alignés avec les fesses, hanches empilées.",
      "Gardez les pieds collés et, en expirant, ouvrez le genou du dessus comme une coquille, sans laisser la hanche basculer en arrière.",
      "Refermez lentement en inspirant.",
      "Faites toutes les répétitions puis changez de côté. Plus difficile : un élastique autour des cuisses.",
    ],
    [
      "Lie on your side, head on your arm, knees bent, heels in line with your glutes, hips stacked.",
      "Keep the feet together and, breathing out, open the top knee like a shell without letting the hip roll back.",
      "Close slowly as you breathe in.",
      "Do all the reps, then switch sides. Harder: a band around the thighs.",
    ],
    [V.GLUTES, V.ABDUCTORS],
  ),
  move(
    "sf-pilates-mermaid",
    "La sirène (mermaid)",
    "Mermaid stretch",
    [
      "Assis, les deux jambes repliées du même côté, une main posée au sol près de la hanche.",
      "En inspirant, levez l'autre bras au-dessus de la tête en vous grandissant.",
      "En expirant, penchez-vous sur le côté au-dessus de la main posée, en ouvrant tout le flanc, les deux fesses au sol.",
      "Revenez en inspirant, faites quelques répétitions puis changez de côté.",
    ],
    [
      "Sit with both legs folded to the same side, one hand on the floor next to your hip.",
      "Breathing in, raise the other arm overhead, sitting tall.",
      "Breathing out, bend sideways over the hand on the floor, opening the whole side of your body, both glutes down.",
      "Come back as you breathe in, do a few reps, then switch sides.",
    ],
    [V.OBLIQUES, V.LATS],
    V.STRETCHING,
  ),

  // Classical mat, intermediate
  move(
    "sf-pilates-roll-up",
    "Roll up (enroulé de colonne)",
    "Roll up",
    [
      "Allongé sur le dos, jambes tendues et serrées, pieds fléchis, bras tendus au-dessus de la tête.",
      "En inspirant, montez les bras vers le plafond. En expirant, enroulez la tête puis la colonne pour décoller vertèbre par vertèbre jusqu'à vous asseoir, puis allongez-vous vers les pieds.",
      "En inspirant, ramenez le bassin à la verticale, puis expirez en déroulant lentement la colonne jusqu'au tapis.",
      "Sans élan : si les pieds se décollent, pliez les genoux ou revenez au demi-enroulé.",
    ],
    [
      "Lie on your back, legs straight and together, feet flexed, arms straight overhead.",
      "Breathing in, bring the arms up to the ceiling. Breathing out, curl the head then the spine off the mat one vertebra at a time up to sitting, then reach towards your feet.",
      "Breathing in, bring the pelvis upright, then breathe out as you slowly roll the spine back down to the mat.",
      "No momentum: if the feet lift, bend the knees or go back to the half roll back.",
    ],
    [V.ABDOMINALS, V.HIP_FLEXOR],
  ),
  move(
    "sf-pilates-double-leg-stretch",
    "Étirement des deux jambes (double leg stretch)",
    "Double leg stretch",
    [
      "Allongé sur le dos, tête et épaules enroulées, genoux vers la poitrine, mains sur les chevilles.",
      "En inspirant, tendez en même temps les bras au-dessus de la tête et les jambes en diagonale, sans bouger le haut du corps.",
      "En expirant, faites un grand cercle avec les bras et ramenez les genoux vers la poitrine.",
      "Bas du dos posé : visez plus haut avec les jambes s'il se décolle.",
    ],
    [
      "Lie on your back, head and shoulders curled up, knees to the chest, hands on the ankles.",
      "Breathing in, reach the arms overhead and the legs out on a diagonal at the same time, without moving the upper body.",
      "Breathing out, circle the arms around and pull the knees back to the chest.",
      "Keep the lower back down: aim the legs higher if it lifts.",
    ],
    [V.ABDOMINALS, V.HIP_FLEXOR],
  ),
  move(
    "sf-pilates-scissors",
    "Ciseaux (single straight leg stretch)",
    "Scissors (single straight leg stretch)",
    [
      "Allongé sur le dos, tête et épaules enroulées, une jambe tendue vers le plafond, l'autre tendue au-dessus du sol.",
      "Attrapez la jambe levée (cheville ou mollet) et tirez-la deux fois vers vous en expirant.",
      "Changez de jambe en ciseaux, les deux jambes bien tendues, le haut du corps immobile.",
      "Gardez le bas du dos au sol et lâchez la jambe si la nuque fatigue.",
    ],
    [
      "Lie on your back, head and shoulders curled up, one leg straight up to the ceiling, the other straight above the floor.",
      "Hold the raised leg (ankle or calf) and pull it towards you twice as you breathe out.",
      "Scissor the legs to switch, both legs straight, the upper body still.",
      "Keep the lower back down and let go of the leg if your neck gets tired.",
    ],
    [V.ABDOMINALS, V.HAMSTRINGS],
  ),
  move(
    "sf-pilates-criss-cross",
    "Criss-cross (rotations croisées)",
    "Criss cross",
    [
      "Allongé sur le dos, mains derrière la tête, tête et épaules enroulées, jambes en table.",
      "En expirant, tendez une jambe et tournez le buste pour amener le coude opposé vers le genou plié.",
      "C'est la cage thoracique qui tourne, le coude arrière reste ouvert et le bassin immobile.",
      "Changez de côté en inspirant, lentement, sans tirer sur la nuque.",
    ],
    [
      "Lie on your back, hands behind your head, head and shoulders curled up, legs in tabletop.",
      "Breathing out, extend one leg and rotate the upper body to bring the opposite elbow towards the bent knee.",
      "The rib cage turns, the back elbow stays open and the pelvis stays still.",
      "Switch sides as you breathe in, slowly, without pulling on the neck.",
    ],
    [V.OBLIQUES, V.ABDOMINALS],
  ),
  move(
    "sf-pilates-single-leg-teaser",
    "Teaser une jambe (single leg teaser)",
    "Single leg teaser",
    [
      "Allongé sur le dos, genoux fléchis et serrés, une jambe tendue dans le prolongement de l'autre cuisse, bras au-dessus de la tête.",
      "En expirant, enroulez la colonne et montez jusqu'à l'équilibre en V, les bras tendus vers le pied levé.",
      "Inspirez en haut, poitrine ouverte, sans laisser la jambe tendue tomber.",
      "En expirant, déroulez la colonne jusqu'au tapis. Faites les répétitions puis changez de jambe.",
    ],
    [
      "Lie on your back, knees bent and together, one leg straight in line with the other thigh, arms overhead.",
      "Breathing out, curl the spine up into a V balance, arms reaching towards the raised foot.",
      "Breathe in at the top, chest open, without letting the straight leg drop.",
      "Breathing out, roll the spine back down to the mat. Do the reps, then switch legs.",
    ],
    [V.ABDOMINALS, V.HIP_FLEXOR],
  ),
  move(
    "sf-pilates-open-leg-rocker",
    "Bascule jambes écartées (open leg rocker)",
    "Open leg rocker",
    [
      "Assis en équilibre derrière les ischions, jambes tendues en V à largeur d'épaules, mains aux chevilles (ou aux mollets).",
      "En inspirant, roulez en arrière jusqu'aux omoplates en gardant la forme du V, jamais sur la nuque.",
      "En expirant, revenez en équilibre en contrôlant avec les abdominaux.",
      "Préparez-vous d'abord en tenant l'équilibre jambes tendues, sans rouler.",
    ],
    [
      "Balance just behind the sit bones, legs straight in a V shoulder-width apart, hands on the ankles (or calves).",
      "Breathing in, roll back to the shoulder blades keeping the V shape, never onto the neck.",
      "Breathing out, roll back up to balance, controlling it with your abs.",
      "Prepare first by holding the balance with straight legs, without rolling.",
    ],
    [V.ABDOMINALS, V.HAMSTRINGS],
  ),
  move(
    "sf-pilates-corkscrew",
    "Tire-bouchon (corkscrew)",
    "Corkscrew",
    [
      "Allongé sur le dos, bras le long du corps, jambes tendues et serrées vers le plafond.",
      "En inspirant, déplacez les deux jambes ensemble d'un côté puis vers le bas, en laissant le bassin rouler légèrement.",
      "En expirant, terminez le cercle de l'autre côté et revenez en haut grâce aux abdominaux.",
      "Alternez le sens. Faites de petits cercles tant que le bas du dos ne reste pas maîtrisé.",
    ],
    [
      "Lie on your back, arms by your sides, legs straight and together up to the ceiling.",
      "Breathing in, move both legs together to one side and then down, letting the pelvis roll slightly.",
      "Breathing out, finish the circle on the other side and come back up using your abs.",
      "Alternate directions. Keep the circles small until your lower back stays controlled.",
    ],
    [V.ABDOMINALS, V.OBLIQUES],
  ),
  move(
    "sf-pilates-double-leg-kick",
    "Coups de pied des deux jambes (double leg kick)",
    "Double leg kick",
    [
      "Allongé sur le ventre, une joue sur le tapis, mains jointes dans le dos, coudes posés au sol.",
      "Donnez trois coups de talons vers les fesses, jambes serrées.",
      "En inspirant, tendez les jambes au sol, allongez les bras vers les pieds et soulevez la poitrine en serrant les omoplates.",
      "Redescendez en tournant la tête de l'autre côté et recommencez.",
    ],
    [
      "Lie on your front, one cheek on the mat, hands clasped behind your back, elbows on the floor.",
      "Kick both heels towards your glutes three times, legs together.",
      "Breathing in, stretch the legs along the floor, reach the arms towards the feet and lift the chest, squeezing the shoulder blades.",
      "Lower, turning your head to the other side, and repeat.",
    ],
    [V.BACK, V.HAMSTRINGS, V.GLUTES],
  ),
  move(
    "sf-pilates-shoulder-bridge",
    "Pont d'épaules (shoulder bridge)",
    "Shoulder bridge",
    [
      "Montez en pont comme pour l'enroulé du bassin : épaules, hanches et genoux alignés, mains au sol.",
      "Tendez une jambe vers le plafond sans laisser le bassin descendre ni tourner.",
      "En expirant, descendez la jambe tendue jusqu'à hauteur du genou, puis remontez-la en inspirant.",
      "Faites les répétitions, reposez le pied, puis changez de jambe.",
    ],
    [
      "Come up into a bridge as for the pelvic curl: shoulders, hips and knees in line, hands on the floor.",
      "Extend one leg up to the ceiling without letting the pelvis drop or twist.",
      "Breathing out, lower the straight leg to knee height, then lift it back as you breathe in.",
      "Do the reps, put the foot down, then switch legs.",
    ],
    [V.GLUTES, V.HAMSTRINGS],
  ),
  move(
    "sf-pilates-leg-pull-front",
    "Planche jambe levée (leg pull front)",
    "Leg pull front",
    [
      "En planche sur les mains, poignets sous les épaules, corps aligné des talons à la tête.",
      "En expirant, levez une jambe tendue de quelques centimètres sans que le bassin bouge.",
      "Reposez-la en inspirant et alternez les jambes.",
      "Plus facile : genoux au sol. Le dos ne doit ni s'affaisser ni monter en pointe.",
    ],
    [
      "Get into a plank on your hands, wrists under the shoulders, body in line from heels to head.",
      "Breathing out, lift one straight leg a few centimetres without the pelvis moving.",
      "Lower it as you breathe in and alternate legs.",
      "Easier: knees down. The back should neither sag nor pike up.",
    ],
    [V.ABDOMINALS, V.SHOULDERS, V.GLUTES],
  ),
  move(
    "sf-pilates-side-bend",
    "Flexion latérale en appui (side bend)",
    "Side bend",
    [
      "Assis sur une hanche, jambes tendues l'une sur l'autre (ou genoux fléchis), main d'appui sous l'épaule.",
      "En expirant, poussez dans la main pour soulever les hanches en planche latérale, l'autre bras qui passe au-dessus de la tête en arc.",
      "Inspirez en haut, corps allongé, épaule d'appui éloignée de l'oreille.",
      "Redescendez en contrôle. Faites les répétitions puis changez de côté.",
    ],
    [
      "Sit on one hip, legs straight and stacked (or knees bent), supporting hand under the shoulder.",
      "Breathing out, press into the hand to lift the hips into a side plank, the other arm sweeping overhead in an arc.",
      "Breathe in at the top, body long, supporting shoulder away from the ear.",
      "Lower under control. Do the reps, then switch sides.",
    ],
    [V.OBLIQUES, V.SHOULDERS],
  ),
  move(
    "sf-pilates-push-up",
    "Pompe Pilates (Pilates push-up)",
    "Pilates push-up",
    [
      "Debout, pieds serrés. En expirant, enroulez la colonne vers l'avant jusqu'à poser les mains au sol (genoux fléchis si besoin).",
      "Marchez avec les mains jusqu'à la position de planche.",
      "Faites 3 pompes coudes serrés le long du corps (genoux au sol pour débuter).",
      "Ramenez les mains vers les pieds, puis déroulez la colonne pour revenir debout.",
    ],
    [
      "Stand with your feet together. Breathing out, roll the spine forward until your hands reach the floor (bend the knees if needed).",
      "Walk the hands out to a plank.",
      "Do 3 push-ups with the elbows close to the body (knees down to start).",
      "Walk the hands back to the feet, then roll the spine up to standing.",
    ],
    [V.CHEST, V.TRICEPS, V.ABDOMINALS],
  ),

  // Classical mat, advanced
  move(
    "sf-pilates-teaser",
    "Teaser",
    "Teaser",
    [
      "Allongé sur le dos, jambes tendues et serrées en diagonale, bras tendus au-dessus de la tête.",
      "En expirant, enroulez la colonne et montez jusqu'à l'équilibre en V, bras parallèles aux jambes.",
      "Inspirez en haut, poitrine ouverte, nuque longue.",
      "En expirant, déroulez la colonne jusqu'au tapis en gardant les jambes en l'air. Sans élan : revenez au teaser une jambe si besoin.",
    ],
    [
      "Lie on your back, legs straight and together on a diagonal, arms straight overhead.",
      "Breathing out, curl the spine up into a V balance, arms parallel to the legs.",
      "Breathe in at the top, chest open, neck long.",
      "Breathing out, roll the spine back down to the mat keeping the legs up. No momentum: go back to the single leg teaser if needed.",
    ],
    [V.ABDOMINALS, V.HIP_FLEXOR],
  ),
  move(
    "sf-pilates-neck-pull",
    "Neck pull (enroulé mains derrière la tête)",
    "Neck pull",
    [
      "Allongé sur le dos, jambes tendues à largeur de hanches, pieds fléchis, mains derrière la tête, coudes ouverts.",
      "En expirant, enroulez-vous jusqu'à l'assise puis vers l'avant, sans tirer sur la nuque avec les mains.",
      "En inspirant, redressez la colonne jusqu'à la verticale, très grand.",
      "En expirant, basculez légèrement en arrière dos droit, puis déroulez lentement jusqu'au tapis.",
    ],
    [
      "Lie on your back, legs straight hip-width apart, feet flexed, hands behind your head, elbows wide.",
      "Breathing out, curl up to sitting and then forward, without pulling on your neck with the hands.",
      "Breathing in, stack the spine up to vertical, very tall.",
      "Breathing out, hinge back slightly with a straight back, then roll down slowly to the mat.",
    ],
    [V.ABDOMINALS, V.BACK],
  ),
  move(
    "sf-pilates-roll-over",
    "Roll over (jambes au-dessus de la tête)",
    "Roll over",
    [
      "Allongé sur le dos, bras le long du corps paumes au sol, jambes tendues et serrées vers le plafond.",
      "En expirant, soulevez le bassin et amenez les jambes au-dessus de la tête, parallèles au sol, le poids sur les omoplates et jamais sur la nuque.",
      "Écartez les jambes à largeur d'épaules et déroulez lentement la colonne jusqu'au tapis.",
      "Resserrez les jambes en haut et recommencez. À éviter en cas de douleur au cou ou au dos.",
    ],
    [
      "Lie on your back, arms by your sides palms down, legs straight and together up to the ceiling.",
      "Breathing out, lift the pelvis and bring the legs over your head, parallel to the floor, the weight on the shoulder blades and never on the neck.",
      "Open the legs shoulder-width apart and slowly roll the spine back down to the mat.",
      "Bring the legs together at the top and repeat. Avoid it if your neck or back hurts.",
    ],
    [V.ABDOMINALS, V.HAMSTRINGS],
  ),
  move(
    "sf-pilates-seal",
    "Le phoque (seal)",
    "Seal",
    [
      "Assis en équilibre, genoux ouverts, plantes des pieds jointes, mains passées entre les jambes et tenant les chevilles par l'extérieur.",
      "Tapez trois fois les pieds l'un contre l'autre, en équilibre.",
      "En inspirant, roulez en arrière jusqu'aux omoplates et tapez trois fois les pieds.",
      "En expirant, revenez en équilibre sans poser les pieds. Jamais de poids sur la nuque.",
    ],
    [
      "Balance with your knees open and the soles of the feet together, hands threaded between the legs holding the ankles from the outside.",
      "Clap the feet together three times while balancing.",
      "Breathing in, roll back to the shoulder blades and clap the feet three times.",
      "Breathing out, roll back up to balance without putting the feet down. Never put weight on the neck.",
    ],
    [V.ABDOMINALS],
  ),
  move(
    "sf-pilates-leg-pull-back",
    "Planche inversée jambe levée (leg pull back)",
    "Leg pull back",
    [
      "Assis, jambes tendues, mains au sol derrière les hanches doigts vers les pieds. Soulevez le bassin en planche inversée.",
      "Le corps forme une ligne droite des épaules aux talons, la poitrine ouverte.",
      "En inspirant, levez une jambe tendue vers le plafond, puis reposez-la en expirant sans que le bassin descende.",
      "Alternez les jambes. Épaules loin des oreilles : arrêtez si les poignets ou les épaules font mal.",
    ],
    [
      "Sit with your legs straight, hands on the floor behind your hips, fingers towards the feet. Lift the pelvis into a reverse plank.",
      "The body makes a straight line from the shoulders to the heels, chest open.",
      "Breathing in, kick one straight leg up to the ceiling, then lower it as you breathe out without the pelvis dropping.",
      "Alternate legs. Shoulders away from the ears: stop if your wrists or shoulders hurt.",
    ],
    [V.GLUTES, V.HAMSTRINGS, V.TRICEPS, V.SHOULDERS],
  ),
];
