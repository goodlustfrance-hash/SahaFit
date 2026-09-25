/**
 * What each called technique is, for the pictures of the guided rounds: which side throws it (lead or rear, for an
 * orthodox stance) and the SahaFit technique drill whose reviewed video shows it (data/free-exercise-db/videos.json,
 * checked by `pnpm run videos:check`). Names and cues in each language: technique-texts.ts. Pure data: tests, the
 * server page and the trainer import it.
 */
import { BAG_LEVELS, COMBOS, comboTokens } from "./combos";

import type { BagDiscipline, BagLevel, Token } from "./combos";

/** Lead = front hand or leg (left for an orthodox stance), rear = back one; both = the whole body. */
export type TechniqueSide = "lead" | "rear" | "both";

export interface Technique {
  side: TechniqueSide;
  /** Technique drill (exercise slug) whose video demonstrates the move. */
  drill: string;
}

export const TECHNIQUES: Record<Token, Technique> = {
  "1": {
    side: "lead",
    drill: "sf-jab",
  },
  "2": {
    side: "rear",
    drill: "sf-cross",
  },
  "3": {
    side: "lead",
    drill: "sf-lead-hook",
  },
  "4": {
    side: "rear",
    drill: "sf-rear-hook",
  },
  "5": {
    side: "lead",
    drill: "sf-lead-uppercut",
  },
  "6": {
    side: "rear",
    drill: "sf-rear-uppercut",
  },
  "1b": {
    side: "lead",
    drill: "sf-jab-body-cross-head",
  },
  "2b": {
    side: "rear",
    drill: "sf-jab-body-cross-head",
  },
  "3b": {
    side: "lead",
    drill: "sf-body-head-combo",
  },
  "4b": {
    side: "rear",
    drill: "sf-body-head-combo",
  },
  SL: {
    side: "both",
    drill: "sf-slip",
  },
  RL: {
    side: "both",
    drill: "sf-roll-under",
  },
  PV: {
    side: "both",
    drill: "sf-pivot-step",
  },
  ST: {
    side: "both",
    drill: "sf-boxing-stance-footwork",
  },
  LK: {
    side: "rear",
    drill: "sf-low-kick",
  },
  MK: {
    side: "rear",
    drill: "sf-roundhouse-kick",
  },
  HK: {
    side: "rear",
    drill: "sf-high-kick",
  },
  T: {
    side: "lead",
    drill: "sf-teep",
  },
  K: {
    side: "rear",
    drill: "sf-knee-strike",
  },
  E: {
    side: "rear",
    drill: "sf-elbow-strike",
  },
  CH: {
    side: "lead",
    drill: "sf-kick-check",
  },
  LC: {
    side: "both",
    drill: "sf-level-change",
  },
  SP: {
    side: "both",
    drill: "sf-sprawl",
  },
  GP: {
    side: "both",
    drill: "sf-double-leg",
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
