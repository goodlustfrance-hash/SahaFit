/**
 * Guided rounds: combinations called out during a bag or shadow round, in the classic numbering system.
 * 1 jab, 2 cross, 3 lead hook, 4 rear hook, 5 lead uppercut, 6 rear uppercut; "b" = to the body.
 */
import { TECHNIQUE_TEXTS } from "./technique-texts";

import type { Locale } from "locales/types";

export const BAG_DISCIPLINES = ["boxing", "muay_thai", "mma"] as const;
export type BagDiscipline = (typeof BAG_DISCIPLINES)[number];
export const BAG_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type BagLevel = (typeof BAG_LEVELS)[number];

export type Token =
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "1b"
  | "2b"
  | "3b"
  | "4b"
  | "SL"
  | "RL"
  | "PV"
  | "ST"
  | "LK"
  | "MK"
  | "HK"
  | "T"
  | "K"
  | "E"
  | "CH"
  | "LC"
  | "SP"
  | "GP";

/** Every technique that can be called (names, spoken words and cues in each language: technique-texts.ts). */
export const TOKENS: readonly Token[] = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "1b",
  "2b",
  "3b",
  "4b",
  "SL",
  "RL",
  "PV",
  "ST",
  "LK",
  "MK",
  "HK",
  "T",
  "K",
  "E",
  "CH",
  "LC",
  "SP",
  "GP",
];

export interface Combo {
  /** Tokens joined by "-", e.g. "1-2-3" */
  code: string;
}

const c = (...codes: string[]): Combo[] => codes.map((code) => ({ code }));

const BOXING: Record<BagLevel, Combo[]> = {
  beginner: c("1", "1-1", "1-2", "1-2", "2-3", "1-2-3", "1-1-2", "1-2-SL", "1-ST", "1-2-1"),
  intermediate: c("1-2-3", "1-2-3-2", "1-1-2", "2-3-2", "1-2-5-2", "1-6-3", "3-2-3", "1-2b-3", "SL-2-3", "1-2-RL-2", "1-2-PV", "1-3-2"),
  advanced: c(
    "1-2-3-2",
    "1-2-5-2-3",
    "1-6-3-2",
    "2-3-2-3",
    "1-2b-3-2",
    "SL-2-3-2",
    "1-2-RL-3-2",
    "3b-3-2",
    "1-1-2-3-2",
    "2-3-6-3",
    "1-2-3-PV-2",
    "5-2-3-2",
  ),
};

const MUAY_THAI: Record<BagLevel, Combo[]> = {
  beginner: c("1-2", "1-2-LK", "T", "1-2-MK", "K", "2-MK", "1-LK", "1-2-K", "CH-2", "T-1-2"),
  intermediate: c(
    "1-2-LK",
    "1-2-3-LK",
    "2-3-MK",
    "T-2-MK",
    "1-2-K-K",
    "CH-2-LK",
    "1-2-E",
    "3-4-K",
    "1-MK-2",
    "1-2-3-K",
    "LK-2-3",
    "2-MK-MK",
  ),
  advanced: c(
    "1-2-3-LK-2",
    "2-3-MK-K",
    "T-2-3-LK",
    "1-2-E-E-K",
    "CH-2-3-LK",
    "1-2-HK",
    "3-4-K-E",
    "1-MK-2-3-LK",
    "LK-2-3-MK",
    "2-3-2-HK",
    "K-K-E-2",
    "1-2-3-2-MK",
  ),
};

const MMA: Record<BagLevel, Combo[]> = {
  beginner: c("1-2", "1-2-LC", "LC-2", "1-2-SP", "SP-2", "1-2-LK", "2-K", "1-GP", "SP-1-2", "1-2-3"),
  intermediate: c(
    "1-2-GP",
    "1-2-3-SP",
    "LC-2-3",
    "SP-2-3",
    "1-2-LK-SP",
    "2-K-K",
    "1-2-3-LC-GP",
    "1-LC-3",
    "SP-1-2-LK",
    "1-2-E",
    "2-3-GP",
    "1-2-MK-SP",
  ),
  advanced: c(
    "1-2-3-GP",
    "1-2-LC-3-2",
    "SP-2-3-LK",
    "1-2-E-K-GP",
    "LC-2-3-2-SP",
    "1-2-3-2-GP",
    "2-3-LK-SP-2",
    "1-1-2-LC-GP",
    "SP-SP-1-2-3",
    "1-2-HK-SP",
    "3-2-3-GP",
    "1-2-K-E-SP",
  ),
};

export const COMBOS: Record<BagDiscipline, Record<BagLevel, Combo[]>> = { boxing: BOXING, muay_thai: MUAY_THAI, mma: MMA };

/** Seconds between two calls */
export const CALL_INTERVAL: Record<BagLevel, number> = { beginner: 9, intermediate: 6, advanced: 4 };

const isToken = (token: string): token is Token => (TOKENS as readonly string[]).includes(token);

/** The techniques of a combo, in order ("1-2b-3" → ["1", "2b", "3"]); unknown codes are left out. */
export const comboTokens = (code: string): Token[] => code.split("-").filter(isToken);

/** "1-2-3" → "Jab – Cross – Lead hook" in the user's language. */
export const comboLabel = (code: string, locale: Locale) =>
  code
    .split("-")
    .map((token) => (isToken(token) ? TECHNIQUE_TEXTS[locale][token].name : token))
    .join(" – ");

/** What the coach's voice says for a combo ("one, two, three"). */
export const comboSpeech = (code: string, locale: Locale) =>
  code
    .split("-")
    .map((token) => (isToken(token) ? TECHNIQUE_TEXTS[locale][token].speak : token))
    .join(", ");

/** Picks the next combo at random, never twice the same in a row */
export function nextCombo(list: Combo[], previous: string | null): Combo {
  if (list.length <= 1) return list[0];
  let pick = list[Math.floor(Math.random() * list.length)];
  while (pick.code === previous) pick = list[Math.floor(Math.random() * list.length)];
  return pick;
}
