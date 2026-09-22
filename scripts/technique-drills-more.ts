/** Second batch of technique drills, alternated with the first batch in the technique sessions. */
import { ExerciseAttributeValueEnum as V } from "@prisma/client";

import type { Drill } from "./technique-drills";

const d = (slug: string, name: string, nameEn: string, steps: string[], stepsEn: string[], muscles: V[], equipment: V = V.BODY_ONLY): Drill => ({
  slug,
  name,
  nameEn,
  steps,
  stepsEn,
  muscles,
  equipment,
});

export const MORE_TECHNIQUE_DRILLS: Drill[] = [
  // Boxing
  d(
    "sf-rear-hook",
    "Crochet du bras arrière",
    "Rear hook",
    [
      "En garde, pivotez sur la pointe du pied arrière et faites tourner la hanche arrière vers l'avant.",
      "Le coude arrière monte à hauteur du poing, bras plié à 90°, et le poing traverse horizontalement la cible.",
      "La main avant reste collée à la joue. Revenez en garde par le même chemin et enchaînez 1-2-3-4.",
    ],
    [
      "From your stance, pivot on the ball of the rear foot and turn the rear hip forward.",
      "The rear elbow rises to fist height, arm bent at 90°, and the fist travels horizontally through the target.",
      "The lead hand stays glued to the cheek. Return the same way and chain 1-2-3-4.",
    ],
    [V.OBLIQUES, V.SHOULDERS],
  ),
  d(
    "sf-lead-uppercut",
    "Uppercut du bras avant",
    "Lead uppercut",
    [
      "En garde, fléchissez légèrement les jambes et transférez le poids sur la jambe avant.",
      "Poussez sur la jambe avant et tournez la hanche : le poing avant remonte court vers le menton, paume vers vous.",
      "Le coude reste devant le corps. Enchaînez uppercut avant puis direct arrière (5-2).",
    ],
    [
      "From your stance, bend the legs slightly and shift your weight onto the lead leg.",
      "Drive off the lead leg and turn the hip: the lead fist rises short towards the chin, palm facing you.",
      "The elbow stays in front of the body. Chain lead uppercut then cross (5-2).",
    ],
    [V.BICEPS, V.SHOULDERS, V.QUADRICEPS],
  ),
  d(
    "sf-double-jab-cross",
    "Double jab, direct",
    "Double jab, cross",
    [
      "Deux jabs rapides en avançant d'un demi-pas à chaque fois, puis direct arrière avec rotation de hanche.",
      "Le premier jab mesure, le deuxième masque le direct. Les deux jabs partent sans que la main revienne complètement.",
      "Terminez par un pas de côté pour sortir de la ligne.",
    ],
    [
      "Two quick jabs, stepping in half a step each time, then a cross with hip rotation.",
      "The first jab measures, the second hides the cross. Both jabs fire without the hand fully returning.",
      "Finish with a side step to get off the line.",
    ],
    [V.SHOULDERS, V.CALVES],
  ),
  d(
    "sf-jab-body-cross-head",
    "Jab au corps, direct à la tête",
    "Jab to the body, cross to the head",
    [
      "Fléchissez les jambes et lancez le jab au plexus, épaule avant haute pour protéger le menton.",
      "Remontez en poussant sur les jambes et enchaînez le direct arrière à la tête pendant que la garde adverse descend.",
      "Le changement de niveau vient des jambes, le buste reste droit.",
    ],
    [
      "Bend the legs and throw the jab to the solar plexus, lead shoulder high to cover the chin.",
      "Drive back up through the legs and chain the cross to the head while the opponent's guard drops.",
      "The level change comes from the legs, the torso stays upright.",
    ],
    [V.QUADRICEPS, V.SHOULDERS],
  ),
  d(
    "sf-pull-counter",
    "Retrait de buste et contre",
    "Pull counter",
    [
      "En garde, imaginez un jab adverse : reculez le buste en transférant le poids sur la jambe arrière, sans reculer les pieds.",
      "Dès que le coup passe devant votre visage, revenez vers l'avant avec un direct arrière.",
      "Gardez les mains hautes pendant le retrait. Alternez avec une esquive latérale pour ne pas être prévisible.",
    ],
    [
      "From your stance, imagine an incoming jab: lean back by shifting the weight onto the rear leg, without moving the feet.",
      "As soon as the punch passes your face, come back forward with a cross.",
      "Keep your hands high during the pull. Alternate with a slip so that you stay unpredictable.",
    ],
    [V.ABDOMINALS, V.QUADRICEPS],
  ),
  d(
    "sf-check-hook",
    "Check hook (crochet en pivot)",
    "Check hook",
    [
      "Imaginez un adversaire qui avance sur vous. Lancez un crochet avant tout en pivotant sur le pied avant.",
      "Le pied arrière balaie vers l'extérieur : vous sortez de la ligne pendant que le crochet touche.",
      "Revenez en garde face au nouvel angle et enchaînez un direct arrière.",
    ],
    [
      "Imagine an opponent rushing in. Throw a lead hook while pivoting on the lead foot.",
      "The rear foot sweeps outward: you leave the line as the hook lands.",
      "Return to your stance facing the new angle and chain a cross.",
    ],
    [V.OBLIQUES, V.CALVES],
  ),
  d(
    "sf-lateral-footwork",
    "Déplacements latéraux et changements de direction",
    "Lateral footwork and direction changes",
    [
      "En garde, déplacez-vous vers la gauche : le pied gauche part, le droit suit. Puis vers la droite : le droit part, le gauche suit.",
      "Changez de direction tous les 3 pas sans croiser les pieds ni sautiller trop haut.",
      "Ajoutez un jab à chaque changement de direction, puis un 1-2.",
    ],
    [
      "From your stance, move left: left foot first, right follows. Then right: right foot first, left follows.",
      "Change direction every 3 steps without crossing the feet or bouncing too high.",
      "Add a jab at every direction change, then a one-two.",
    ],
    [V.CALVES, V.QUADRICEPS],
  ),
  d(
    "sf-shoulder-roll",
    "Shoulder roll (défense de l'épaule)",
    "Shoulder roll",
    [
      "Garde légèrement de profil, main arrière haute contre la joue, main avant basse devant la hanche.",
      "Imaginez un direct adverse : tournez l'épaule avant vers l'intérieur pour dévier le coup avec l'épaule.",
      "Le buste tourne, le poids passe sur la jambe arrière, et vous ripostez d'un direct arrière.",
    ],
    [
      "Stance slightly bladed, rear hand high against the cheek, lead hand low in front of the hip.",
      "Imagine an incoming cross: turn the lead shoulder inward to deflect the punch with the shoulder.",
      "The torso turns, the weight shifts onto the rear leg, and you counter with a cross.",
    ],
    [V.OBLIQUES, V.SHOULDERS],
  ),

  // Muay Thai
  d(
    "sf-switch-kick",
    "Switch kick (coup de pied jambe avant après changement d'appui)",
    "Switch kick",
    [
      "En garde, inversez rapidement la position des pieds d'un petit saut : la jambe avant devient la jambe arrière.",
      "Sans pause, lancez le coup de pied circulaire avec cette jambe, en pivotant sur le pied d'appui.",
      "Revenez en garde normale. Le changement d'appui doit être discret et rapide.",
    ],
    [
      "From your stance, quickly swap your feet with a small hop: the lead leg becomes the rear leg.",
      "With no pause, throw the roundhouse kick with that leg, pivoting on the standing foot.",
      "Return to your normal stance. The switch must be subtle and fast.",
    ],
    [V.GLUTES, V.OBLIQUES, V.CALVES],
  ),
  d(
    "sf-high-kick",
    "High kick",
    "High kick",
    [
      "Échauffez bien les hanches. Petit pas diagonal du pied avant, pointe vers l'extérieur.",
      "Lancez la jambe arrière en arc de cercle vers la tête imaginaire, en pivotant complètement sur le pied d'appui et en penchant légèrement le buste.",
      "Frappez avec le tibia ou le cou-de-pied, laissez la jambe traverser et revenez en garde. Montez la hauteur progressivement.",
    ],
    [
      "Warm up the hips well. Small diagonal step with the lead foot, toes outward.",
      "Swing the rear leg in an arc towards the imaginary head, pivoting fully on the standing foot and leaning the torso slightly.",
      "Strike with the shin or instep, let the leg travel through and return to your stance. Raise the height gradually.",
    ],
    [V.GLUTES, V.HIP_FLEXOR, V.OBLIQUES],
  ),
  d(
    "sf-rear-teep",
    "Teep de la jambe arrière",
    "Rear teep",
    [
      "En garde, montez le genou arrière vers la poitrine en avançant légèrement les hanches.",
      "Tendez la jambe et poussez avec la plante du pied au niveau du ventre, en penchant le buste en arrière pour la portée.",
      "Ramenez le genou avant de reposer le pied. Enchaînez teep arrière puis direct arrière.",
    ],
    [
      "From your stance, drive the rear knee up towards the chest while pushing the hips slightly forward.",
      "Extend the leg and push with the ball of the foot at belly height, leaning the torso back for reach.",
      "Bring the knee back before setting the foot down. Chain rear teep then cross.",
    ],
    [V.HIP_FLEXOR, V.QUADRICEPS, V.GLUTES],
  ),
  d(
    "sf-diagonal-elbow",
    "Coude descendant en diagonale",
    "Diagonal downward elbow",
    [
      "À courte distance, levez le coude arrière au-dessus de la tête, main vers l'arrière de votre crâne.",
      "Abattez le coude en diagonale vers la clavicule ou l'arcade imaginaire, en pivotant sur le pied arrière.",
      "L'autre main protège le visage. Enchaînez coude descendant puis genou.",
    ],
    [
      "At close range, raise the rear elbow above the head, hand towards the back of your skull.",
      "Chop the elbow diagonally down towards the imaginary collarbone or brow, pivoting on the rear foot.",
      "The other hand protects the face. Chain downward elbow then knee.",
    ],
    [V.SHOULDERS, V.ABDOMINALS],
  ),
  d(
    "sf-catch-and-sweep",
    "Saisie de jambe et balayage",
    "Kick catch and sweep",
    [
      "Imaginez un middle kick adverse : bloquez-le avec le bras et refermez le bras autour de la jambe, main haute en protection.",
      "Avancez d'un pas, tirez la jambe saisie vers vous et balayez la jambe d'appui imaginaire avec votre pied avant.",
      "Revenez en garde. Répétez lentement, la coordination compte plus que la vitesse.",
    ],
    [
      "Imagine an incoming body kick: block it with the arm and wrap the arm around the leg, other hand high.",
      "Step in, pull the caught leg towards you and sweep the imaginary standing leg with your lead foot.",
      "Return to your stance. Repeat slowly, coordination matters more than speed.",
    ],
    [V.BICEPS, V.ADDUCTORS, V.ABDOMINALS],
  ),
  d(
    "sf-clinch-knees-alternate",
    "Genoux en clinch, alternés",
    "Alternating clinch knees",
    [
      "Saisissez une nuque imaginaire, coudes serrés, hanches en retrait.",
      "Tirez la nuque vers le bas et montez un genou, puis reposez le pied en arrière et montez l'autre genou sans pause.",
      "Restez sur la pointe du pied d'appui et gardez le rythme régulier pendant tout le round.",
    ],
    [
      "Grab an imaginary neck, elbows tight, hips back.",
      "Pull the neck down and drive one knee, then set the foot back and drive the other knee with no pause.",
      "Stay on the ball of the standing foot and keep a steady rhythm for the whole round.",
    ],
    [V.HIP_FLEXOR, V.ABDOMINALS, V.LATS],
  ),

  // Wrestling & MMA
  d(
    "sf-pummeling-solo",
    "Pummeling (bataille des dessous)",
    "Pummeling (underhook battle)",
    [
      "Debout, imaginez un partenaire poitrine contre poitrine. Un bras passe sous son aisselle (dessous), l'autre par-dessus (dessus).",
      "Faites glisser le bras du dessus vers l'intérieur pour prendre le dessous, pendant que l'autre bras passe dessus : les bras nagent en alternance.",
      "Gardez la tête collée sur le côté, les hanches basses et le rythme régulier.",
    ],
    [
      "Standing, imagine a partner chest to chest. One arm goes under their armpit (underhook), the other over (overhook).",
      "Swim the overhook arm inside to take the underhook while the other arm goes over: the arms swim alternately.",
      "Keep the head tight on the side, the hips low and a steady rhythm.",
    ],
    [V.SHOULDERS, V.BACK],
  ),
  d(
    "sf-body-lock-lift",
    "Body lock et soulevé",
    "Body lock and lift",
    [
      "Enlacez une taille imaginaire avec les deux bras, mains verrouillées dans le dos, hanches sous les siennes.",
      "Fléchissez les jambes, collez la poitrine et soulevez en poussant les hanches vers l'avant et vers le haut.",
      "Tournez d'un quart de tour et reposez. Le dos reste droit : la force vient des jambes.",
    ],
    [
      "Wrap an imaginary waist with both arms, hands locked behind the back, your hips under theirs.",
      "Bend the legs, glue your chest and lift by driving the hips forward and up.",
      "Turn a quarter turn and set down. The back stays straight: the power comes from the legs.",
    ],
    [V.GLUTES, V.QUADRICEPS, V.BACK],
  ),
  d(
    "sf-sprawl-to-strikes",
    "Sprawl puis frappes",
    "Sprawl to strikes",
    [
      "Depuis la garde, sprawl : jambes en arrière, hanches au sol, poitrine haute.",
      "Relevez-vous vite en ramenant les pieds sous vous et enchaînez direct arrière, crochet avant.",
      "Reculez d'un pas. Répétez en alternant le côté de la hanche que vous tournez.",
    ],
    [
      "From your stance, sprawl: legs back, hips to the floor, chest up.",
      "Get up fast by bringing the feet under you and chain cross, lead hook.",
      "Step back. Repeat, alternating the hip you turn.",
    ],
    [V.FULL_BODY],
  ),
  d(
    "sf-wall-sprawl-drive",
    "Sprawl et poussée contre le mur",
    "Wall sprawl and drive",
    [
      "Face à un mur, posez les deux mains dessus à hauteur de poitrine, corps incliné.",
      "Jetez les jambes en arrière en sprawl, mains toujours au mur, puis ramenez les pieds et poussez le mur avec les hanches comme pour plaquer un adversaire.",
      "Enchaînez sans pause. Ce travail imite la défense contre la cage.",
    ],
    [
      "Facing a wall, put both hands on it at chest height, body leaning.",
      "Shoot the legs back into a sprawl, hands still on the wall, then bring the feet in and drive the wall with the hips as if pinning an opponent.",
      "Chain without pause. This mimics cage defence.",
    ],
    [V.FULL_BODY, V.SHOULDERS],
    V.WALL,
  ),

  // Grappling
  d(
    "sf-armbar-from-guard-solo",
    "Clé de bras depuis la garde (solo)",
    "Armbar from guard (solo)",
    [
      "Allongé sur le dos, imaginez un adversaire dans votre garde fermée dont vous tenez le bras droit.",
      "Placez le pied gauche sur sa hanche, pivotez les hanches vers la droite en montant la jambe droite sur son dos.",
      "Passez la jambe gauche par-dessus sa tête, serrez les genoux, montez les hanches en tenant le bras contre votre poitrine. Revenez et changez de côté.",
    ],
    [
      "Lie on your back, imagine an opponent in your closed guard whose right arm you control.",
      "Put your left foot on their hip, pivot the hips to the right while bringing the right leg over their back.",
      "Swing the left leg over their head, squeeze the knees, raise the hips holding the arm to your chest. Come back and switch sides.",
    ],
    [V.HIP_FLEXOR, V.ABDOMINALS, V.ADDUCTORS],
  ),
  d(
    "sf-triangle-solo",
    "Triangle depuis la garde (solo)",
    "Triangle choke from guard (solo)",
    [
      "Sur le dos, imaginez une main adverse posée sur votre ventre et l'autre sur le tapis.",
      "Montez les hanches, passez une jambe par-dessus sa nuque et verrouillez ce pied derrière le genou de l'autre jambe.",
      "Tirez la tête vers le bas avec les deux mains et serrez les cuisses. Tenez 3 secondes, relâchez, changez de côté.",
    ],
    [
      "On your back, imagine one opponent's hand on your belly and the other on the mat.",
      "Lift the hips, swing one leg over their neck and lock that foot behind the knee of the other leg.",
      "Pull the head down with both hands and squeeze the thighs. Hold 3 seconds, release, switch sides.",
    ],
    [V.ADDUCTORS, V.ABDOMINALS, V.HIP_FLEXOR],
  ),
  d(
    "sf-side-control-escape-solo",
    "Sortie de contrôle latéral (solo)",
    "Side control escape (solo)",
    [
      "Allongé sur le dos, imaginez un adversaire couché en travers de votre poitrine.",
      "Cadrez avec un avant-bras contre son cou et l'autre contre sa hanche, montez sur un pont pour créer de l'espace.",
      "Faites une crevette vers l'extérieur et ramenez le genou entre vous et lui pour retrouver la garde.",
    ],
    [
      "Lie on your back, imagine an opponent lying across your chest.",
      "Frame with one forearm on their neck and the other on their hip, bridge to create space.",
      "Hip escape outward and bring the knee between you and them to recover guard.",
    ],
    [V.GLUTES, V.OBLIQUES, V.SHOULDERS],
  ),
  d(
    "sf-toreando-pass-solo",
    "Passage de garde toreando (solo)",
    "Toreando pass (solo)",
    [
      "Debout face à une garde ouverte imaginaire, saisissez ses deux tibias, bras tendus, dos droit.",
      "Poussez ses jambes d'un côté en faisant un pas rapide de l'autre côté, comme un torero.",
      "Descendez aussitôt en contrôle latéral, genoux au sol, poitrine lourde. Alternez les côtés.",
    ],
    [
      "Standing in front of an imaginary open guard, grab both shins, arms straight, back straight.",
      "Push the legs to one side while stepping quickly to the other side, like a bullfighter.",
      "Drop straight into side control, knees down, chest heavy. Alternate sides.",
    ],
    [V.QUADRICEPS, V.SHOULDERS, V.ABDOMINALS],
  ),
  d(
    "sf-back-take-hip-heist",
    "Prise de dos par hip heist",
    "Back take with hip heist",
    [
      "Assis, imaginez un adversaire en contrôle latéral ou en position montée basse.",
      "Posez une main derrière vous, montez les hanches et faites passer la jambe libre sous vous en pivotant, comme pour vous relever.",
      "Terminez à genoux derrière lui, une main au sol, l'autre sur son dos. Revenez et changez de côté.",
    ],
    [
      "Sitting, imagine an opponent in side control or low mount.",
      "Post one hand behind you, lift the hips and swing the free leg underneath while pivoting, as if standing up.",
      "Finish on your knees behind them, one hand on the floor, the other on their back. Come back and switch sides.",
    ],
    [V.GLUTES, V.ABDOMINALS, V.SHOULDERS],
  ),
  d(
    "sf-turtle-to-stand",
    "Sortie de tortue et relevé",
    "Turtle to stand-up",
    [
      "À quatre pattes, coudes serrés contre les genoux, tête rentrée : position de tortue.",
      "Avancez un genou vers l'extérieur, posez le pied, puis relevez-vous en poussant sur ce pied en gardant le dos droit et une main devant le visage.",
      "Reculez d'un pas en garde. Alternez les côtés.",
    ],
    [
      "On all fours, elbows tight to the knees, head tucked: turtle position.",
      "Step one knee outward, plant the foot, then stand up by driving off that foot, back straight and one hand in front of the face.",
      "Step back into your stance. Alternate sides.",
    ],
    [V.QUADRICEPS, V.GLUTES, V.BACK],
  ),
];
