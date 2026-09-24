/**
 * Guided rounds: combinations called out during a bag or shadow round, in the classic numbering system.
 * 1 jab, 2 cross, 3 lead hook, 4 rear hook, 5 lead uppercut, 6 rear uppercut; "b" = to the body.
 */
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

interface TokenText {
  fr: string;
  en: string;
  /** Short spoken form, French */
  speakFr: string;
  speakEn: string;
}

export const TOKENS: Record<Token, TokenText> = {
  "1": { fr: "Jab", en: "Jab", speakFr: "un", speakEn: "one" },
  "2": { fr: "Direct", en: "Cross", speakFr: "deux", speakEn: "two" },
  "3": { fr: "Crochet avant", en: "Lead hook", speakFr: "trois", speakEn: "three" },
  "4": { fr: "Crochet arrière", en: "Rear hook", speakFr: "quatre", speakEn: "four" },
  "5": { fr: "Uppercut avant", en: "Lead uppercut", speakFr: "cinq", speakEn: "five" },
  "6": { fr: "Uppercut arrière", en: "Rear uppercut", speakFr: "six", speakEn: "six" },
  "1b": { fr: "Jab au corps", en: "Jab to the body", speakFr: "un corps", speakEn: "one body" },
  "2b": { fr: "Direct au corps", en: "Cross to the body", speakFr: "deux corps", speakEn: "two body" },
  "3b": { fr: "Crochet avant au corps", en: "Lead hook to the body", speakFr: "trois corps", speakEn: "three body" },
  "4b": { fr: "Crochet arrière au corps", en: "Rear hook to the body", speakFr: "quatre corps", speakEn: "four body" },
  SL: { fr: "Esquive", en: "Slip", speakFr: "esquive", speakEn: "slip" },
  RL: { fr: "Roulé", en: "Roll", speakFr: "roulé", speakEn: "roll" },
  PV: { fr: "Pivot", en: "Pivot", speakFr: "pivot", speakEn: "pivot" },
  ST: { fr: "Pas de retrait", en: "Step back", speakFr: "recule", speakEn: "step back" },
  LK: { fr: "Low kick", en: "Low kick", speakFr: "low kick", speakEn: "low kick" },
  MK: { fr: "Middle kick", en: "Body kick", speakFr: "middle kick", speakEn: "body kick" },
  HK: { fr: "High kick", en: "High kick", speakFr: "high kick", speakEn: "high kick" },
  T: { fr: "Teep", en: "Teep", speakFr: "teep", speakEn: "teep" },
  K: { fr: "Genou", en: "Knee", speakFr: "genou", speakEn: "knee" },
  E: { fr: "Coude", en: "Elbow", speakFr: "coude", speakEn: "elbow" },
  CH: { fr: "Check", en: "Check", speakFr: "check", speakEn: "check" },
  LC: { fr: "Changement de niveau", en: "Level change", speakFr: "niveau", speakEn: "level" },
  SP: { fr: "Sprawl", en: "Sprawl", speakFr: "sprawl", speakEn: "sprawl" },
  GP: { fr: "Entrée en jambes", en: "Shoot", speakFr: "shoot", speakEn: "shoot" },
};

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

/** The techniques of a combo, in order ("1-2b-3" → ["1", "2b", "3"]); unknown codes are left out. */
export const comboTokens = (code: string): Token[] =>
  code.split("-").filter((token): token is Token => Object.prototype.hasOwnProperty.call(TOKENS, token));

export const comboLabel = (code: string, lang: "fr" | "en") =>
  code
    .split("-")
    .map((token) => TOKENS[token as Token]?.[lang] ?? token)
    .join(" – ");

export const comboSpeech = (code: string, lang: "fr" | "en") =>
  code
    .split("-")
    .map((token) => (lang === "fr" ? TOKENS[token as Token]?.speakFr : TOKENS[token as Token]?.speakEn) ?? token)
    .join(", ");

/** Picks the next combo at random, never twice the same in a row */
export function nextCombo(list: Combo[], previous: string | null): Combo {
  if (list.length <= 1) return list[0];
  let pick = list[Math.floor(Math.random() * list.length)];
  while (pick.code === previous) pick = list[Math.floor(Math.random() * list.length)];
  return pick;
}
