/**
 * What each called technique is, for the pictures of the guided rounds: which side throws it (lead or rear, for an
 * orthodox stance), what kind of move it is, the SahaFit technique drill whose reviewed video shows it
 * (data/free-exercise-db/videos.json, checked by `pnpm run videos:check`), and a one-line cue. Pure data: tests, the
 * server page and the trainer import it. French cues use "vous", like the rest of the guided rounds screen.
 */
import { BAG_LEVELS, COMBOS, comboTokens } from "./combos";

import type { BagDiscipline, BagLevel, Token } from "./combos";

/** Lead = front hand or leg (left for an orthodox stance), rear = back one; both = the whole body. */
export type TechniqueSide = "lead" | "rear" | "both";

export interface Technique {
  side: TechniqueSide;
  /** Technique drill (exercise slug) whose video demonstrates the move. */
  drill: string;
  tipFr: string;
  tipEn: string;
}

export const TECHNIQUES: Record<Token, Technique> = {
  "1": {
    side: "lead",
    drill: "sf-jab",
    tipFr: "Bras avant tendu droit vers le visage, poing qui tourne, l'autre main au menton.",
    tipEn: "Lead arm straight to the face, turn the fist, other hand on the chin.",
  },
  "2": {
    side: "rear",
    drill: "sf-cross",
    tipFr: "Bras arrière droit, la hanche et le talon arrière tournent pour donner la puissance.",
    tipEn: "Rear arm straight, turn the rear hip and heel for power.",
  },
  "3": {
    side: "lead",
    drill: "sf-lead-hook",
    tipFr: "Coude levé à hauteur d'épaule, bras en crochet à 90°, le corps tourne avec le coup.",
    tipEn: "Elbow up at shoulder height, arm bent at 90°, turn the body with the punch.",
  },
  "4": {
    side: "rear",
    drill: "sf-rear-hook",
    tipFr: "Même crochet côté arrière : pivotez sur le pied arrière, main avant au visage.",
    tipEn: "Same hook with the rear hand: pivot on the rear foot, lead hand stays on the face.",
  },
  "5": {
    side: "lead",
    drill: "sf-lead-uppercut",
    tipFr: "Fléchissez un peu les jambes, puis remontez le poing avant de bas en haut vers le menton.",
    tipEn: "Dip the knees a little, then drive the lead fist upward to the chin.",
  },
  "6": {
    side: "rear",
    drill: "sf-rear-uppercut",
    tipFr: "Poing arrière de bas en haut, poussée de la jambe arrière, coude près du corps.",
    tipEn: "Rear fist from low to high, push from the rear leg, elbow close to the body.",
  },
  "1b": {
    side: "lead",
    drill: "sf-jab-body-cross-head",
    tipFr: "Descendez en pliant les genoux (sans vous pencher) et envoyez le jab à l'estomac.",
    tipEn: "Drop by bending the knees (not the waist) and jab to the stomach.",
  },
  "2b": {
    side: "rear",
    drill: "sf-jab-body-cross-head",
    tipFr: "Genoux fléchis, direct arrière au plexus, puis remontez aussitôt en garde.",
    tipEn: "Knees bent, rear straight to the solar plexus, come straight back up to guard.",
  },
  "3b": {
    side: "lead",
    drill: "sf-body-head-combo",
    tipFr: "Crochet avant sous les côtes : coude près de la hanche, le corps tourne.",
    tipEn: "Lead hook under the ribs: elbow near the hip, turn the body.",
  },
  "4b": {
    side: "rear",
    drill: "sf-body-head-combo",
    tipFr: "Crochet arrière au foie : genoux fléchis, pivot sur le pied arrière.",
    tipEn: "Rear hook to the liver: knees bent, pivot on the rear foot.",
  },
  SL: {
    side: "both",
    drill: "sf-slip",
    tipFr: "Petit décalage de la tête sur le côté en pliant les genoux, les yeux sur l'adversaire.",
    tipEn: "Small side move of the head by bending the knees, eyes on the opponent.",
  },
  RL: {
    side: "both",
    drill: "sf-roll-under",
    tipFr: "Passez sous le crochet en dessinant un U : fléchissez, décalez-vous, remontez de l'autre côté.",
    tipEn: "Roll under a hook in a U: bend, shift, come up on the other side.",
  },
  PV: {
    side: "both",
    drill: "sf-pivot-step",
    tipFr: "Pivotez sur le pied avant pour sortir de l'axe, puis revenez en garde.",
    tipEn: "Pivot on the lead foot to step off the line, then back to guard.",
  },
  ST: {
    side: "both",
    drill: "sf-boxing-stance-footwork",
    tipFr: "Un pas en arrière, le pied arrière d'abord, sans croiser les jambes.",
    tipEn: "One step back, rear foot first, never cross the feet.",
  },
  LK: {
    side: "rear",
    drill: "sf-low-kick",
    tipFr: "Jambe arrière en fouetté vers la cuisse, tibia qui frappe, le bras arrière descend.",
    tipEn: "Rear leg whips into the thigh with the shin, rear arm swings down.",
  },
  MK: {
    side: "rear",
    drill: "sf-roundhouse-kick",
    tipFr: "Pivot sur le pied d'appui, la hanche tourne, tibia au niveau des côtes.",
    tipEn: "Pivot on the standing foot, turn the hip, shin to the ribs.",
  },
  HK: {
    side: "rear",
    drill: "sf-high-kick",
    tipFr: "Même fouetté, plus haut vers la tête : buste penché, la main avant protège.",
    tipEn: "Same kick, up to the head: lean back, lead hand protects the face.",
  },
  T: {
    side: "lead",
    drill: "sf-teep",
    tipFr: "Montez le genou avant, puis repoussez avec la plante du pied vers le ventre.",
    tipEn: "Lift the lead knee, then push with the ball of the foot to the stomach.",
  },
  K: {
    side: "rear",
    drill: "sf-knee-strike",
    tipFr: "Tirez les mains vers le bas et montez le genou arrière droit devant vous, hanche en avant.",
    tipEn: "Pull the hands down and drive the rear knee straight up, hip forward.",
  },
  E: {
    side: "rear",
    drill: "sf-elbow-strike",
    tipFr: "Coude arrière à l'horizontale, à hauteur du visage, la main près de votre tête.",
    tipEn: "Rear elbow level at face height, hand close to your head.",
  },
  CH: {
    side: "lead",
    drill: "sf-kick-check",
    tipFr: "Levez le genou avant sur le côté pour bloquer le low kick avec le tibia.",
    tipEn: "Lift the lead knee to the side to block the low kick with the shin.",
  },
  LC: {
    side: "both",
    drill: "sf-level-change",
    tipFr: "Descendez le bassin en pliant les jambes, dos droit, mains en garde.",
    tipEn: "Drop the hips by bending the legs, back straight, hands up.",
  },
  SP: {
    side: "both",
    drill: "sf-sprawl",
    tipFr: "Jetez les jambes en arrière et plaquez les hanches au sol, puis relevez-vous vite.",
    tipEn: "Throw the legs back and drop the hips to the floor, then get up fast.",
  },
  GP: {
    side: "both",
    drill: "sf-double-leg",
    tipFr: "Descendez, genou avant vers le sol, et foncez les bras vers l'arrière des cuisses.",
    tipEn: "Drop, lead knee toward the floor, and drive the arms behind the thighs.",
  },
};

/** Canonical order of the techniques (the order of TECHNIQUES): punches, body shots, defense, kicks, grappling. */
const ORDER = Object.keys(TECHNIQUES) as Token[];

/** The techniques called at a discipline and level (every combo of that level), each once, in canonical order. */
export function techniquesOf(discipline: BagDiscipline, level: BagLevel): Token[] {
  const used = new Set(COMBOS[discipline][level].flatMap((combo) => comboTokens(combo.code)));
  return ORDER.filter((token) => used.has(token));
}

/** Every technique a discipline calls at any level. */
export function allTechniquesOf(discipline: BagDiscipline): Token[] {
  const used = new Set(BAG_LEVELS.flatMap((level) => techniquesOf(discipline, level)));
  return ORDER.filter((token) => used.has(token));
}

/** YouTube id of each technique's video, from the drill videos (videos.json); techniques without one are left out. */
export function techniqueVideoIds(drillVideos: Readonly<Record<string, string>>): Partial<Record<Token, string>> {
  const ids: Partial<Record<Token, string>> = {};
  for (const token of ORDER) {
    const id = Object.prototype.hasOwnProperty.call(drillVideos, TECHNIQUES[token].drill) ? drillVideos[TECHNIQUES[token].drill] : null;
    if (typeof id === "string" && /^[A-Za-z0-9_-]{11}$/.test(id)) ids[token] = id;
  }
  return ids;
}
