import { describe, expect, it } from "vitest";

import { summarizeRun } from "../model/summary";
import { sanitizeSettings } from "../model/settings";
import { finishRun, startRun } from "../model/session";
import { compilePlan } from "../model/plan";
import {
  HIIT_ACTIVE_KEY,
  HIIT_HISTORY_KEY,
  HIIT_HISTORY_MAX,
  HIIT_SETTINGS_KEY,
  createHiitStorage,
  sanitizeCalories,
  sanitizeHistoryEntry,
} from "./hiit-storage";

import type { HiitCalorieEstimate } from "../model/types";
import type { HiitHistoryEntry, KeyValueStorage } from "./hiit-storage";

const T0 = Date.UTC(2026, 8, 24, 7, 0, 0);
const CATALOG = { burpees: { exerciseId: "ex-burpees", nameFr: "Burpees", nameEn: "Burpees" } };
const SETTINGS = sanitizeSettings({ format: "tabata", blocks: 1, prepareS: 10, moves: ["burpees"] });
const ESTIMATE: HiitCalorieEstimate = { status: "estimated", reason: null, totalKcal: 42.5, activeKcal: 37.2, model: "compendium-hiit-v1" };

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function finishedEntry(index: number, overrides: Partial<HiitHistoryEntry> = {}): HiitHistoryEntry {
  const startedAt = T0 + index * 3_600_000;
  const run = startRun(SETTINGS, CATALOG, startedAt, `run-${index}`);
  const plan = compilePlan(run.settings);
  const finished = finishRun(run, plan, startedAt + 60_000);
  return {
    v: 1,
    id: finished.id,
    startedAt,
    finishedAt: finished.endedAt ?? startedAt,
    format: finished.settings.format,
    settings: finished.settings,
    summary: summarizeRun(finished, plan, startedAt + 60_000),
    catalog: finished.catalog,
    kcal: ESTIMATE,
    rating: null,
    saveStatus: "saved",
    ...overrides,
  };
}

describe("settings", () => {
  it("round-trips the settings, sanitized", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    expect(storage.readSettings()).toBeNull();
    expect(storage.writeSettings({ ...SETTINGS, voice: false })).toBe(true);
    expect(storage.readSettings()).toEqual({ ...SETTINGS, voice: false });
  });

  it("ignores corrupted JSON and non-object values", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    memory.data.set(HIIT_SETTINGS_KEY, "{not json");
    expect(storage.readSettings()).toBeNull();
    memory.data.set(HIIT_SETTINGS_KEY, "[1,2,3]");
    expect(storage.readSettings()).toBeNull();
    memory.data.set(HIIT_SETTINGS_KEY, "42");
    expect(storage.readSettings()).toBeNull();
  });

  it("repairs garbage fields and filters moves with the catalog check", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    memory.data.set(HIIT_SETTINGS_KEY, JSON.stringify({ format: "hiit", workS: "NaN", rounds: 9999, moves: ["burpees", "gone", 3] }));
    const settings = storage.readSettings({ isKnownMove: (key) => key === "burpees" });
    expect(settings?.format).toBe("hiit");
    expect(settings?.rounds).toBe(50);
    expect(Number.isFinite(settings?.workS)).toBe(true);
    expect(settings?.moves).toEqual(["burpees"]);
  });
});

describe("active run", () => {
  it("round-trips a run and clears it", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    const run = startRun(SETTINGS, CATALOG, T0, "abc");
    expect(storage.writeActive(run)).toBe(true);
    expect(storage.readActive()).toEqual(run);
    expect(storage.clearActive()).toBe(true);
    expect(storage.readActive()).toBeNull();
    expect(memory.data.has(HIIT_ACTIVE_KEY)).toBe(false);
  });

  it("ignores a corrupted or foreign value", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    memory.data.set(HIIT_ACTIVE_KEY, "{\"v\":1,");
    expect(storage.readActive()).toBeNull();
    memory.data.set(HIIT_ACTIVE_KEY, JSON.stringify({ v: 2, id: "hiit-x" }));
    expect(storage.readActive()).toBeNull();
    memory.data.set(HIIT_ACTIVE_KEY, "null");
    expect(storage.readActive()).toBeNull();
  });
});

describe("history", () => {
  it("keeps the newest HIIT_HISTORY_MAX entries, newest first", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    for (let i = 0; i < HIIT_HISTORY_MAX + 5; i++) expect(storage.pushHistory(finishedEntry(i))).toBe(true);
    const history = storage.readHistory();
    expect(history).toHaveLength(HIIT_HISTORY_MAX);
    expect(history[0].id).toBe(`hiit-run-${HIIT_HISTORY_MAX + 4}`);
    expect(history[HIIT_HISTORY_MAX - 1].id).toBe("hiit-run-5");
  });

  it("replaces an entry with the same id instead of adding a copy", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    storage.pushHistory(finishedEntry(1));
    storage.pushHistory(finishedEntry(1, { rating: 4 }));
    const history = storage.readHistory();
    expect(history).toHaveLength(1);
    expect(history[0].rating).toBe(4);
    expect(storage.findHistory("hiit-run-1")?.rating).toBe(4);
    expect(storage.findHistory("hiit-unknown")).toBeNull();
  });

  it("never stores a body weight, even when one is passed along", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    const entry = { ...finishedEntry(1), weightKg: 72, kcal: { ...ESTIMATE, weightKg: 72 } } as HiitHistoryEntry;
    storage.pushHistory(entry);
    const raw = memory.data.get(HIIT_HISTORY_KEY) ?? "";
    expect(raw).not.toContain("weight");
    expect(raw).not.toContain("72");
    expect(storage.readHistory()[0].kcal).toEqual(ESTIMATE);
  });

  it("skips corrupted entries and keeps the valid ones", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    const good = finishedEntry(1);
    const badSummary = { ...finishedEntry(2), summary: { ...good.summary, effortMs: Number.NaN } };
    const negative = { ...finishedEntry(3), summary: { ...good.summary, activeMs: -5 } };
    const badDates = { ...finishedEntry(4), finishedAt: T0 - 1 };
    memory.data.set(HIIT_HISTORY_KEY, JSON.stringify([good, badSummary, negative, badDates, null, "x", { v: 1 }]));
    expect(storage.readHistory().map((entry) => entry.id)).toEqual([good.id]);
  });

  it("returns an empty history for corrupted JSON", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    memory.data.set(HIIT_HISTORY_KEY, "[{");
    expect(storage.readHistory()).toEqual([]);
    memory.data.set(HIIT_HISTORY_KEY, "{}");
    expect(storage.readHistory()).toEqual([]);
  });

  it("updates the feeling, the calories and the save status", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    storage.pushHistory(finishedEntry(1, { kcal: null }));
    expect(storage.updateHistory("hiit-run-1", { rating: 5, kcal: ESTIMATE, saveStatus: "failed" })).toBe(true);
    expect(storage.findHistory("hiit-run-1")).toMatchObject({ rating: 5, kcal: ESTIMATE, saveStatus: "failed" });
    expect(storage.updateHistory("hiit-run-1", { rating: 9 })).toBe(true);
    expect(storage.findHistory("hiit-run-1")?.rating).toBeNull();
    expect(storage.updateHistory("hiit-missing", { rating: 3 })).toBe(false);
  });

  it("keeps the new entry when the storage is nearly full", () => {
    const memory = memoryStorage();
    let limit = Infinity;
    const tight: KeyValueStorage = {
      getItem: memory.getItem,
      removeItem: memory.removeItem,
      setItem(key, value) {
        if (value.length > limit) throw new Error("QuotaExceededError");
        memory.setItem(key, value);
      },
    };
    const storage = createHiitStorage(() => tight);
    for (let i = 0; i < 20; i++) storage.pushHistory(finishedEntry(i));
    limit = (memory.data.get(HIIT_HISTORY_KEY) ?? "").length / 2;
    expect(storage.pushHistory(finishedEntry(100))).toBe(true);
    const history = storage.readHistory();
    expect(history[0].id).toBe("hiit-run-100");
    expect(history.length).toBeLessThan(20);
  });

  it("keeps the entries a retry or a pending feeling still needs when the storage is nearly full", () => {
    const memory = memoryStorage();
    let limit = Infinity;
    const tight: KeyValueStorage = {
      getItem: memory.getItem,
      removeItem: memory.removeItem,
      setItem(key, value) {
        if (value.length > limit) throw new Error("QuotaExceededError");
        memory.setItem(key, value);
      },
    };
    const storage = createHiitStorage(() => tight);
    for (let i = 0; i < 20; i++) {
      const extra = i === 2 ? { saveStatus: "failed" as const } : i === 3 ? { rating: 4, ratingPending: true as const } : {};
      storage.pushHistory(finishedEntry(i, extra));
    }
    limit = (memory.data.get(HIIT_HISTORY_KEY) ?? "").length / 2;
    expect(storage.pushHistory(finishedEntry(100))).toBe(true);
    const ids = storage.readHistory().map((entry) => entry.id);
    expect(ids[0]).toBe("hiit-run-100");
    expect(ids).toContain("hiit-run-2");
    expect(ids).toContain("hiit-run-3");
    expect(ids.length).toBeLessThan(20);
  });

  it("updateHistory(id, { ratingPending: true }) then { ratingPending: false } removes the flag", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    storage.pushHistory(finishedEntry(1));
    expect(storage.updateHistory("hiit-run-1", { rating: 4, ratingPending: true })).toBe(true);
    expect(storage.findHistory("hiit-run-1")).toMatchObject({ rating: 4, ratingPending: true });
    expect(storage.updateHistory("hiit-run-1", { ratingPending: false })).toBe(true);
    const entry = storage.findHistory("hiit-run-1");
    expect(entry?.rating).toBe(4);
    expect(entry).not.toHaveProperty("ratingPending");
    expect(memory.data.get(HIIT_HISTORY_KEY)).not.toContain("ratingPending");
  });

  it("removeHistory removes one entry and keeps the others in order", () => {
    const memory = memoryStorage();
    const storage = createHiitStorage(() => memory);
    for (let i = 1; i <= 3; i++) storage.pushHistory(finishedEntry(i, { rating: i }));
    expect(storage.removeHistory("hiit-run-2")).toBe(true);
    expect(storage.readHistory().map((entry) => [entry.id, entry.rating])).toEqual([
      ["hiit-run-3", 3],
      ["hiit-run-1", 1],
    ]);
    expect(storage.findHistory("hiit-run-2")).toBeNull();
  });

  it("removeHistory of an unknown id returns true without writing", () => {
    const memory = memoryStorage();
    const writes: string[] = [];
    const storage = createHiitStorage(() => ({
      getItem: memory.getItem,
      removeItem: memory.removeItem,
      setItem(key, value) {
        writes.push(key);
        memory.setItem(key, value);
      },
    }));
    storage.pushHistory(finishedEntry(1));
    writes.length = 0;
    expect(storage.removeHistory("hiit-unknown")).toBe(true);
    expect(writes).toEqual([]);
    expect(storage.readHistory()).toHaveLength(1);
  });

  it("removeHistory returns false when the write throws", () => {
    const memory = memoryStorage();
    let full = false;
    const storage = createHiitStorage(() => ({
      getItem: memory.getItem,
      removeItem: memory.removeItem,
      setItem(key, value) {
        if (full) throw new Error("QuotaExceededError");
        memory.setItem(key, value);
      },
    }));
    storage.pushHistory(finishedEntry(1));
    storage.pushHistory(finishedEntry(2));
    full = true;
    expect(storage.removeHistory("hiit-run-1")).toBe(false);
    // Still stored: the caller can tell it was not removed
    expect(storage.findHistory("hiit-run-1")).not.toBeNull();
    expect(storage.readHistory()).toHaveLength(2);
  });
});

describe("unavailable or failing storage", () => {
  it("never throws when localStorage is missing", () => {
    const storage = createHiitStorage(() => null);
    expect(storage.readSettings()).toBeNull();
    expect(storage.writeSettings(SETTINGS)).toBe(false);
    expect(storage.readActive()).toBeNull();
    expect(storage.writeActive(startRun(SETTINGS, CATALOG, T0, "a"))).toBe(false);
    expect(storage.clearActive()).toBe(false);
    expect(storage.readHistory()).toEqual([]);
    expect(storage.pushHistory(finishedEntry(1))).toBe(false);
  });

  it("never throws when every access throws (blocked storage)", () => {
    const throwing: KeyValueStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    const storage = createHiitStorage(() => throwing);
    expect(storage.readSettings()).toBeNull();
    expect(storage.readActive()).toBeNull();
    expect(storage.writeActive(startRun(SETTINGS, CATALOG, T0, "a"))).toBe(false);
    expect(storage.clearActive()).toBe(false);
    expect(storage.readHistory()).toEqual([]);
    expect(storage.updateHistory("hiit-run-1", { rating: 2 })).toBe(false);

    const accessorThrows = createHiitStorage(() => {
      throw new Error("SecurityError");
    });
    expect(accessorThrows.readActive()).toBeNull();
    expect(accessorThrows.writeSettings(SETTINGS)).toBe(false);
  });
});

describe("sanitizers", () => {
  it("accepts only complete calorie estimates of the HIIT model", () => {
    expect(sanitizeCalories(ESTIMATE)).toEqual(ESTIMATE);
    expect(sanitizeCalories({ ...ESTIMATE, totalKcal: Number.POSITIVE_INFINITY })).toBeNull();
    expect(sanitizeCalories({ ...ESTIMATE, activeKcal: -1 })).toBeNull();
    expect(sanitizeCalories({ ...ESTIMATE, model: "compendium-2011-met-v1" })).toBeNull();
    expect(sanitizeCalories({ status: "unavailable", reason: "no_weight", totalKcal: 12, activeKcal: 3, model: "compendium-hiit-v1" })).toEqual({
      status: "unavailable",
      reason: "no_weight",
      totalKcal: null,
      activeKcal: null,
      model: "compendium-hiit-v1",
    });
    expect(sanitizeCalories({ status: "unavailable", reason: "other", model: "compendium-hiit-v1" })).toBeNull();
  });

  it("takes the format from the settings and defaults an unknown save status to failed", () => {
    const entry = finishedEntry(1);
    const cleaned = sanitizeHistoryEntry({ ...entry, format: "hiit", saveStatus: "whatever", extra: "dropped" });
    expect(cleaned?.format).toBe("tabata");
    expect(cleaned?.saveStatus).toBe("failed");
    expect(cleaned).not.toHaveProperty("extra");
  });

  it("keeps ratingPending only when true", () => {
    const entry = finishedEntry(1, { rating: 3 });
    expect(sanitizeHistoryEntry({ ...entry, ratingPending: true })?.ratingPending).toBe(true);
    for (const value of ["yes", "true", 1, false, null, {}]) {
      const cleaned = sanitizeHistoryEntry({ ...entry, ratingPending: value });
      expect(cleaned?.rating).toBe(3);
      expect(cleaned).not.toHaveProperty("ratingPending");
    }
    expect(sanitizeHistoryEntry(entry)).not.toHaveProperty("ratingPending");
  });
});
