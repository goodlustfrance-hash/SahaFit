import { describe, expect, it } from "vitest";

import { runningFr } from "../../i18n/running.fr";
import { runningEn } from "../../i18n/running.en";
import { createAnnouncementFormatter } from "./announcement-texts";

import type { TFunction } from "locales/client";
import type { Lap } from "../../model/types";

/** Minimal stand-in of next-international's t(): nested keys, "#zero/#one/#other" plurals, "{param}" replacement. */
function fakeT(namespace: Record<string, unknown>, locale: string): TFunction {
  const flat = new Map<string, string>();
  const walk = (value: unknown, prefix: string) => {
    if (typeof value === "string") flat.set(prefix, value);
    else for (const [key, child] of Object.entries(value as Record<string, unknown>)) walk(child, `${prefix}.${key}`);
  };
  walk(namespace, "running");
  const rules = new Intl.PluralRules(locale);
  const t = (key: string, params: Record<string, string | number> = {}) => {
    let message = flat.get(key);
    if (message === undefined && "count" in params) {
      const count = Number(params.count);
      const zero = count === 0 ? flat.get(`${key}#zero`) : undefined;
      message = zero ?? flat.get(`${key}#${rules.select(count)}`) ?? flat.get(`${key}#other`);
    }
    if (message === undefined) throw new Error(`missing key ${key}`);
    return message.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]));
  };
  return t as unknown as TFunction;
}

const lap = (patch: Partial<Lap>): Lap => ({
  index: 0,
  kind: "auto",
  startActiveMs: 0,
  endActiveMs: 312_000,
  durationMs: 312_000,
  distanceM: 1000,
  paceSecPerKm: 312,
  complete: true,
  ...patch,
});

describe("announcement texts", () => {
  const fr = createAnnouncementFormatter(fakeT(runningFr, "fr"), "fr", () => 6);
  const en = createAnnouncementFormatter(fakeT(runningEn, "en"), "en", () => 6);

  it("speaks a lap with words, not clock notation", () => {
    expect(fr({ kind: "lap", lap: lap({ index: 2 }) })).toBe("Tour 3 : 1 kilomètre en 5 minutes 12 secondes. Allure : 5 minutes 12 au kilomètre.");
    expect(en({ kind: "lap", lap: lap({ index: 2 }) })).toBe("Lap 3: 1 kilometre in 5 minutes 12 seconds. Pace 5 minutes 12 per kilometre.");
  });

  it("absorbs float noise on an exact kilometre and truncates decimals", () => {
    expect(fr({ kind: "lap", lap: lap({ distanceM: 999.9999999 }) })).toContain("1 kilomètre en");
    expect(fr({ kind: "lap", lap: lap({ distanceM: 1_509.9, durationMs: 60_000, paceSecPerKm: null }) })).toBe("Tour 1 : 1,5 kilomètres en 1 minute.");
    expect(fr({ kind: "lap", lap: lap({ distanceM: 450.7, durationMs: 125_000, paceSecPerKm: 277 }) })).toBe(
      "Tour 1 : 450 mètres en 2 minutes 5 secondes. Allure : 4 minutes 37 au kilomètre.",
    );
  });

  it("stays silent (vibration only) rather than speaking invalid numbers", () => {
    expect(fr({ kind: "lap", lap: lap({ durationMs: Number.NaN }) })).toBeNull();
    expect(fr({ kind: "lap", lap: lap({ distanceM: -1 }) })).toBeNull();
  });

  it("announces goals and interval phases", () => {
    expect(fr({ kind: "goal", milestone: 50 })).toBe("50 pour cent de ton objectif.");
    expect(fr({ kind: "goal_reached" })).toBe("Objectif atteint, bravo !");
    expect(fr({ kind: "phase", phaseIndex: 1, phase: { index: 1, kind: "work", repeat: 2, target: { type: "distance", meters: 400 } } })).toBe(
      "Effort 2 sur 6 : 400 mètres.",
    );
    expect(fr({ kind: "phase", phaseIndex: 2, phase: { index: 2, kind: "recovery", repeat: 2, target: { type: "time", ms: 90_000 } } })).toBe(
      "Récupération : 1 minute 30 secondes.",
    );
    expect(fr({ kind: "phase", phaseIndex: 0, phase: { index: 0, kind: "warmup", repeat: null, target: { type: "time", ms: 600_000 } } })).toBe(
      "Échauffement : 10 minutes.",
    );
    expect(fr({ kind: "intervals_done" })).toBe("Fractionné terminé.");
    expect(fr({ kind: "auto_pause" })).toBe("Pause automatique.");
    expect(en({ kind: "auto_resume" })).toBe("Resuming.");
  });

  it("says a background interruption in whole minutes (seconds below one), and the screen warning", () => {
    expect(fr({ kind: "interrupted", durationMs: 192_000 })).toBe("Suivi interrompu pendant 3 minutes. Cette distance n'est pas comptée.");
    expect(fr({ kind: "interrupted", durationMs: 45_400 })).toBe("Suivi interrompu pendant 45 secondes. Cette distance n'est pas comptée.");
    expect(en({ kind: "interrupted", durationMs: 60_000 })).toBe("Tracking interrupted for 1 minute. That distance is not counted.");
    expect(fr({ kind: "screen_lost" })).toBe("Attention : l'écran peut s'éteindre. Touche-le pour le garder allumé.");
  });
});
