import { describe, expect, it } from "vitest";

import { defaultSettings } from "../../model/settings";
import { compilePlan } from "../../model/plan";
import { hiitPt } from "../../i18n/hiit.pt";
import { hiitFr } from "../../i18n/hiit.fr";
import { hiitEn } from "../../i18n/hiit.en";
import { hiitAr } from "../../i18n/hiit.ar";
import { createHiitCueFormatter, intervalScreenReaderText, moveCue, moveName, phaseLabel, spokenDuration } from "./cue-texts";

import type { TFunction } from "locales/client";
import type { CompiledPlan, HiitCatalogEntry, HiitSettings, PlanInterval } from "../../model/types";

// ---------------------------------------------------------------------------------------------------------------
// A t() over the real dictionaries: plural forms through Intl.PluralRules, {placeholders} replaced, missing keys throw
// ---------------------------------------------------------------------------------------------------------------

type Dictionary = { readonly [key: string]: string | Dictionary };

function flatten(value: Dictionary, prefix: string, out: Map<string, string>): Map<string, string> {
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof child === "string") out.set(path, child);
    else flatten(child, path, out);
  }
  return out;
}

function fakeT(dictionary: Dictionary, locale: string): TFunction {
  const flat = flatten({ hiit: dictionary }, "", new Map());
  const plural = new Intl.PluralRules(locale);
  const t = (key: string, params?: Record<string, string | number>) => {
    let value = flat.get(key);
    if (value === undefined && params && "count" in params) {
      value = flat.get(`${key}#${plural.select(Number(params.count))}`) ?? flat.get(`${key}#other`);
    }
    if (value === undefined) throw new Error(`missing key ${key}`);
    return value.replace(/\{(\w+)\}/g, (match, name: string) => (params && name in params ? String(params[name]) : match));
  };
  return t as unknown as TFunction;
}

const tFr = fakeT(hiitFr as unknown as Dictionary, "fr");
const tEn = fakeT(hiitEn as unknown as Dictionary, "en");

const settingsWith = (overrides: Partial<HiitSettings>): HiitSettings => ({ ...defaultSettings(), moves: ["burpee"], ...overrides });

function speakAt(
  t: TFunction,
  locale: string,
  plan: CompiledPlan,
  settings: HiitSettings,
  interval: PlanInterval,
  catalog: Record<string, HiitCatalogEntry> = {},
) {
  const format = createHiitCueFormatter(t, locale);
  return format({ kind: "phase", interval, next: plan.intervals[interval.index + 1] ?? null, plan, settings, catalog });
}

const works = (plan: CompiledPlan) => plan.intervals.filter((interval) => interval.kind === "work");
const rests = (plan: CompiledPlan) => plan.intervals.filter((interval) => interval.kind === "rest");

describe("spokenDuration", () => {
  it("writes durations in words, never as a clock", () => {
    expect(spokenDuration(tFr, 20_000)).toBe("20 secondes");
    expect(spokenDuration(tFr, 1_000)).toBe("1 seconde");
    expect(spokenDuration(tFr, 60_000)).toBe("1 minute");
    expect(spokenDuration(tFr, 90_000)).toBe("1 minute 30 secondes");
    expect(spokenDuration(tFr, 180_000)).toBe("3 minutes");
    expect(spokenDuration(tEn, 90_000)).toBe("1 minute 30 seconds");
  });

  it("joins minutes and seconds the way each language says it", () => {
    const tPt = fakeT(hiitPt as unknown as Dictionary, "pt");
    const tAr = fakeT(hiitAr as unknown as Dictionary, "ar");
    expect(spokenDuration(tPt, 90_000)).toBe("1 minuto e 30 segundos");
    expect(spokenDuration(tPt, 120_000)).toBe("2 minutos");
    expect(spokenDuration(tAr, 90_000)).toBe("دقيقة واحدة و30 ثانية");
    expect(spokenDuration(tAr, 30_000)).toBe("30 ثانية");
  });

  it("returns null for a value that cannot be spoken", () => {
    expect(spokenDuration(tFr, Number.NaN)).toBeNull();
    expect(spokenDuration(tFr, -1)).toBeNull();
    expect(spokenDuration(tFr, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe("moveName / moveCue", () => {
  it("uses the i18n name and cue of a catalog move", () => {
    expect(moveName(tFr, "fr", "burpee")).toBe(hiitFr.moves.burpee.name);
    expect(moveName(tEn, "en", "burpee")).toBe(hiitEn.moves.burpee.name);
    expect(moveCue(tFr, "burpee")).toBe(hiitFr.moves.burpee.cue);
  });

  it("falls back to the names snapshotted at the start, then to null (never an invented label)", () => {
    const catalog = { old_move: { exerciseId: null, nameFr: "Ancien mouvement", nameEn: "Old move" } };
    expect(moveName(tFr, "fr", "old_move", catalog)).toBe("Ancien mouvement");
    expect(moveName(tEn, "en", "old_move", catalog)).toBe("Old move");
    expect(moveName(tFr, "fr", "old_move", {})).toBeNull();
    expect(moveName(tFr, "fr", "constructor", {})).toBeNull();
    expect(moveName(tFr, "fr", null)).toBeNull();
    expect(moveCue(tFr, "old_move")).toBeNull();
  });
});

describe("createHiitCueFormatter", () => {
  it("speaks a Tabata block: first move, move names, next move at each rest, last round once", () => {
    const settings = settingsWith({});
    const plan = compilePlan(settings);
    const prepare = plan.intervals[0];
    expect(prepare.kind).toBe("prepare");
    expect(speakAt(tFr, "fr", plan, settings, prepare)).toBe("Prépare-toi. Premier exercice : Burpees.");
    expect(speakAt(tFr, "fr", plan, settings, works(plan)[0])).toBe("Burpees !");
    expect(speakAt(tFr, "fr", plan, settings, rests(plan)[0])).toBe("Repos. Ensuite : Burpees.");
    // The rest before the last work says "Dernier tour"; the last work then only names the move
    const lastRest = rests(plan)[rests(plan).length - 1];
    expect(speakAt(tFr, "fr", plan, settings, lastRest)).toBe("Repos. Dernier tour : Burpees.");
    const lastWork = works(plan)[works(plan).length - 1];
    expect(lastWork.lastWork).toBe(true);
    expect(speakAt(tFr, "fr", plan, settings, lastWork)).toBe("Burpees !");
    expect(speakAt(tEn, "en", plan, settings, rests(plan)[0])).toBe("Rest. Next: Burpees.");
  });

  it("says \"Dernier tour\" at the last work itself when no rest comes before it", () => {
    const settings = settingsWith({ format: "hiit", workS: 30, restS: 0, rounds: 3 });
    const plan = compilePlan(settings);
    const lastWork = works(plan)[works(plan).length - 1];
    expect(speakAt(tFr, "fr", plan, settings, lastWork)).toBe("Dernier tour ! Burpees !");
    expect(speakAt(tFr, "fr", plan, settings, works(plan)[1])).toBe("Burpees !");
  });

  it("announces the block rest and the start of each new block", () => {
    const settings = settingsWith({ blocks: 2, moves: ["burpee", "squat"], exerciseMode: "single" });
    const plan = compilePlan(settings);
    const blockRest = plan.intervals.find((interval) => interval.kind === "block_rest");
    expect(blockRest).toBeDefined();
    expect(speakAt(tFr, "fr", plan, settings, blockRest as PlanInterval)).toBe("Fin du bloc 1. Récupère 1 minute. Ensuite : Squat.");
    const firstOfBlock2 = works(plan).find((interval) => interval.block === 2 && interval.round === 1) as PlanInterval;
    expect(speakAt(tFr, "fr", plan, settings, firstOfBlock2)).toBe("Bloc 2 sur 2. Squat !");
    // The first block is not announced as a block (nothing to compare it with yet)
    expect(speakAt(tFr, "fr", plan, settings, works(plan)[0])).toBe("Burpees !");
  });

  it("speaks the warm-up and the cool-down with their duration", () => {
    const settings = settingsWith({ warmupS: 180, cooldownS: 120 });
    const plan = compilePlan(settings);
    const warmup = plan.intervals.find((interval) => interval.kind === "warmup") as PlanInterval;
    const cooldown = plan.intervals.find((interval) => interval.kind === "cooldown") as PlanInterval;
    expect(speakAt(tFr, "fr", plan, settings, warmup)).toBe("Échauffement, 3 minutes.");
    expect(speakAt(tFr, "fr", plan, settings, cooldown)).toBe("Retour au calme, 2 minutes. Respire.");
  });

  it("ends with a finish text, a different one when the user stopped early", () => {
    const settings = settingsWith({});
    const plan = compilePlan(settings);
    const format = createHiitCueFormatter(tFr, "fr");
    expect(format({ kind: "finished", early: false, plan, settings })).toBe("Terminé ! Bravo.");
    expect(format({ kind: "finished", early: true, plan, settings })).toBe("Séance terminée.");
  });

  it("stays silent on a work whose move is unknown, and uses the snapshot names otherwise", () => {
    const settings = settingsWith({ moves: ["old_move"] });
    const plan = compilePlan(settings);
    expect(speakAt(tFr, "fr", plan, settings, works(plan)[0])).toBeNull();
    const catalog = { old_move: { exerciseId: null, nameFr: "Ancien", nameEn: "Old" } };
    expect(speakAt(tFr, "fr", plan, settings, works(plan)[0], catalog)).toBe("Ancien !");
    expect(speakAt(tFr, "fr", plan, settings, rests(plan)[0])).toBe("Repos.");
  });

  it("never leaves a placeholder, undefined or NaN in any text of any plan, in French and English", () => {
    const variants: HiitSettings[] = [
      settingsWith({}),
      settingsWith({ blocks: 3, blockRestS: 90, warmupS: 120, cooldownS: 300, prepareS: 5 }),
      settingsWith({ format: "hiit", workS: 45, restS: 15, rounds: 12, blocks: 2, blockRestS: 0, exerciseMode: "circuit", moves: ["burpee", "squat", "plank"] }),
      settingsWith({ format: "hiit", workS: 40, restS: 0, rounds: 5, exerciseMode: "alternate", moves: ["jumping_jack", "pushup"], prepareS: 0 }),
    ];
    for (const [t, locale] of [
      [tFr, "fr"],
      [tEn, "en"],
    ] as const) {
      for (const settings of variants) {
        const plan = compilePlan(settings);
        for (const interval of plan.intervals) {
          const spoken = speakAt(t, locale, plan, settings, interval);
          const sr = intervalScreenReaderText(t, locale, interval, plan, settings, {});
          for (const text of [spoken, sr]) {
            expect(typeof text).toBe("string");
            expect(text).not.toMatch(/\{|\}|undefined|NaN|null/);
          }
        }
      }
    }
  });
});

describe("intervalScreenReaderText", () => {
  it("describes the interval that just started, once, with its duration in words", () => {
    const settings = settingsWith({ cooldownS: 120 });
    const plan = compilePlan(settings);
    const text = (interval: PlanInterval | null) => intervalScreenReaderText(tFr, "fr", interval, plan, settings, {});
    expect(text(plan.intervals[0])).toBe("Prépare-toi, 10 secondes. Ensuite : Burpees.");
    expect(text(works(plan)[2])).toBe("Effort, tour 3 sur 8 : Burpees, 20 secondes.");
    expect(text(rests(plan)[0])).toBe("Repos, 10 secondes. Ensuite : Burpees.");
    expect(text(plan.intervals[plan.intervals.length - 1])).toBe("Retour au calme, 2 minutes.");
    expect(text(null)).toBe("Séance terminée.");
  });

  it("names the block when there are several", () => {
    const settings = settingsWith({ blocks: 2, moves: ["burpee", "squat"] });
    const plan = compilePlan(settings);
    const firstOfBlock2 = works(plan).find((interval) => interval.block === 2 && interval.round === 1) as PlanInterval;
    expect(intervalScreenReaderText(tFr, "fr", firstOfBlock2, plan, settings, {})).toBe("Effort, bloc 2 sur 2, tour 1 sur 8 : Squat, 20 secondes.");
  });
});

describe("phaseLabel", () => {
  it("has a label for every interval kind", () => {
    for (const kind of ["prepare", "warmup", "work", "rest", "block_rest", "cooldown"] as const) {
      expect(phaseLabel(tFr, kind)).toBe(hiitFr.live.phase[kind]);
    }
  });
});
