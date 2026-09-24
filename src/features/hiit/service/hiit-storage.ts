/**
 * Local storage of the HIIT module (localStorage, this browser only):
 * - `sahafit.hiit.settings.v1`: the last settings of the setup screen (cue toggles included);
 * - `sahafit.hiit.active.v1`: the session in progress (HiitRun), so a reload or a killed page can be recovered;
 * - `sahafit.hiit.history.v1`: the last 30 finished sessions (summary numbers, settings, the catalog snapshot of the moves
 *   used, calories with their model id, feeling, save status). It lets the summary be shown again after a reload and the
 *   feeling be saved later; the workout itself lives in the workout session history (workout-session.local.ts).
 *
 * Every access is wrapped in try/catch: storage can be missing (server render), blocked (private browsing, cookies off) or
 * full, and a stored value can be corrupted (truncated write, older build, hand edit). A value that cannot be used is
 * ignored, never a crash, and everything read is sanitized. The body weight is never stored here: an entry only keeps
 * the calories and the model that produced them, and unknown fields are dropped on write and on read.
 */
import { MAX_MOVES, MOVE_KEY_PATTERN, sanitizeSettings } from "../model/settings";
import { isHiitSessionId, sanitizeRun } from "../model/session";

import type {
  HiitCalorieEstimate,
  HiitCatalogEntry,
  HiitFormat,
  HiitRun,
  HiitSettings,
  HiitSummary,
  IntervalKind,
  MoveSetSummary,
} from "../model/types";
import type { SanitizeOptions } from "../model/settings";

export const HIIT_SETTINGS_KEY = "sahafit.hiit.settings.v1";
export const HIIT_ACTIVE_KEY = "sahafit.hiit.active.v1";
export const HIIT_HISTORY_KEY = "sahafit.hiit.history.v1";
/** Finished sessions kept in the HIIT history (newest first). */
export const HIIT_HISTORY_MAX = 30;
/** Bound on the sets kept per move of a stored summary: far above a real session (10 blocks × 50 rounds), against garbage. */
const MAX_SETS_PER_MOVE = 1000;
const MAX_NAME_LENGTH = 200;
const MAX_ID_LENGTH = 100;
const MAX_DATE_MS = 8.64e15;
/** The only calorie model of the module (see model/calories.ts); an estimate from another model is not trusted. */
const CALORIE_MODEL: HiitCalorieEstimate["model"] = "compendium-hiit-v1";

/** The part of the Storage API used here (window.localStorage, or a fake in tests). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * What happened to the workout session of a finished run:
 * - saved: written to the local workout history (it syncs from there when signed in);
 * - nothing_to_save: less than 1 s of effort, nothing to keep;
 * - failed: the browser refused the write (storage full or blocked); the run stays in the active key so it can be retried.
 */
export type HiitSaveStatus = "saved" | "nothing_to_save" | "failed";

export interface HiitHistoryEntry {
  v: 1;
  /** Run id ("hiit-…"), also the id of the saved workout session. */
  id: string;
  /** Wall ms of the Start tap. */
  startedAt: number;
  /** Wall ms of the end of the run (the exact plan end for an automatic finish). */
  finishedAt: number;
  format: HiitFormat;
  /** Settings of the run ("Refaire la même séance"). */
  settings: HiitSettings;
  summary: HiitSummary;
  /** Names and exercise ids of the moves used (snapshot of the run). */
  catalog: Record<string, HiitCatalogEntry>;
  /** Null when no estimate was recorded (the UI computes it from the profile weight, which is never stored here). */
  kcal: HiitCalorieEstimate | null;
  /** Feeling 1–5. */
  rating: number | null;
  saveStatus: HiitSaveStatus;
  /**
   * The feeling still has to reach the server copy: it was given after the local copy was gone (uploaded and removed by
   * the sync, or deleted). Absent otherwise.
   */
  ratingPending?: true;
}

export type HiitHistoryPatch = Partial<Pick<HiitHistoryEntry, "kcal" | "rating" | "saveStatus">> & {
  /** false (or absent in the entry) once the feeling reached the server copy. */
  ratingPending?: boolean;
};

export interface HiitStorage {
  /** Last settings, sanitized (moves filtered by `isKnownMove` when given); null when none or unreadable. */
  readSettings(options?: SanitizeOptions): HiitSettings | null;
  /** False when the browser refused the write. */
  writeSettings(settings: HiitSettings): boolean;
  /** The stored run, sanitized; null when none or unusable. Its status is as stored: recovery is the controller's job. */
  readActive(): HiitRun | null;
  writeActive(run: HiitRun): boolean;
  clearActive(): boolean;
  /** Newest first, at most HIIT_HISTORY_MAX, one entry per id. */
  readHistory(): HiitHistoryEntry[];
  findHistory(id: string): HiitHistoryEntry | null;
  /** Adds the entry, replacing an entry with the same id. False when the entry is not valid or was not written. */
  pushHistory(entry: HiitHistoryEntry): boolean;
  /** Updates the feeling, the calories or the save status of an entry. False when absent or not written. */
  updateHistory(id: string, patch: HiitHistoryPatch): boolean;
  /** Removes the entry (its workout session was deleted). True when it is not stored any more. */
  removeHistory(id: string): boolean;
}

// ---------------------------------------------------------------------------------------------------------------
// Sanitizers
// ---------------------------------------------------------------------------------------------------------------

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);
const isNonNegative = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const isDateMs = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 && value <= MAX_DATE_MS;

const INTERVAL_KINDS: readonly IntervalKind[] = ["prepare", "warmup", "work", "rest", "block_rest", "cooldown"];
const SAVE_STATUSES: readonly HiitSaveStatus[] = ["saved", "nothing_to_save", "failed"];
const SUMMARY_NUMBERS = [
  "elapsedMs",
  "activeMs",
  "pausedMs",
  "effortMs",
  "restMs",
  "warmupMs",
  "cooldownMs",
  "roundsCompleted",
  "roundsPlanned",
] as const;

function sanitizeRating(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5 ? value : null;
}

function sanitizeSets(value: unknown): MoveSetSummary[] {
  if (!Array.isArray(value)) return [];
  const sets: MoveSetSummary[] = [];
  for (const set of value) {
    if (sets.length >= MAX_SETS_PER_MOVE) break;
    if (!isRecord(set) || !isNonNegative(set.plannedMs) || !isNonNegative(set.doneMs)) continue;
    sets.push({ plannedMs: set.plannedMs, doneMs: set.doneMs });
  }
  return sets;
}

/**
 * A stored summary, or null when one of its numbers is not a finite non-negative number: a corrupted total is not
 * repaired with a guess, the entry is dropped instead. Malformed per-move items are skipped.
 */
export function sanitizeSummary(raw: unknown): HiitSummary | null {
  if (!isRecord(raw) || !isRecord(raw.perKind)) return null;
  for (const key of SUMMARY_NUMBERS) if (!isNonNegative(raw[key])) return null;
  const perKindRaw = raw.perKind;
  const perKind = {} as Record<IntervalKind, number>;
  for (const kind of INTERVAL_KINDS) {
    const value = perKindRaw[kind];
    if (!isNonNegative(value)) return null;
    perKind[kind] = value;
  }
  const perMove: HiitSummary["perMove"] = [];
  if (Array.isArray(raw.perMove)) {
    for (const item of raw.perMove) {
      if (perMove.length >= MAX_MOVES) break;
      if (!isRecord(item) || typeof item.move !== "string" || !MOVE_KEY_PATTERN.test(item.move)) continue;
      if (!isNonNegative(item.effortMs)) continue;
      perMove.push({ move: item.move, effortMs: item.effortMs, sets: sanitizeSets(item.sets) });
    }
  }
  const roundsCompleted = raw.roundsCompleted as number;
  const roundsPlanned = raw.roundsPlanned as number;
  return {
    elapsedMs: raw.elapsedMs as number,
    activeMs: raw.activeMs as number,
    pausedMs: raw.pausedMs as number,
    effortMs: raw.effortMs as number,
    restMs: raw.restMs as number,
    warmupMs: raw.warmupMs as number,
    cooldownMs: raw.cooldownMs as number,
    roundsCompleted,
    roundsPlanned,
    // Derived from the two counts when missing: a pure function of stored numbers, not a guess
    completedPlan: typeof raw.completedPlan === "boolean" ? raw.completedPlan : roundsPlanned > 0 && roundsCompleted === roundsPlanned,
    perMove,
    perKind,
  };
}

/** Catalog snapshot of an entry: well-formed move keys with names (own properties only, so "__proto__" is never a key). */
function sanitizeCatalog(raw: unknown): Record<string, HiitCatalogEntry> {
  const catalog: Record<string, HiitCatalogEntry> = {};
  if (!isRecord(raw)) return catalog;
  let count = 0;
  for (const key of Object.keys(raw)) {
    if (count >= MAX_MOVES) break;
    if (!MOVE_KEY_PATTERN.test(key) || !hasOwn(raw, key)) continue;
    const entry = raw[key];
    if (!isRecord(entry) || typeof entry.nameFr !== "string" || typeof entry.nameEn !== "string") continue;
    const exerciseId = typeof entry.exerciseId === "string" && entry.exerciseId.trim() !== "" ? entry.exerciseId : null;
    catalog[key] = {
      exerciseId,
      nameFr: entry.nameFr.slice(0, MAX_NAME_LENGTH),
      nameEn: entry.nameEn.slice(0, MAX_NAME_LENGTH),
    };
    count++;
  }
  return catalog;
}

/** A calorie estimate as calories.ts produces it, or null (never a partial estimate with a made-up number). */
export function sanitizeCalories(raw: unknown): HiitCalorieEstimate | null {
  if (!isRecord(raw) || raw.model !== CALORIE_MODEL) return null;
  if (raw.status === "estimated") {
    if (!isNonNegative(raw.totalKcal) || !isNonNegative(raw.activeKcal)) return null;
    return { status: "estimated", reason: null, totalKcal: raw.totalKcal, activeKcal: raw.activeKcal, model: CALORIE_MODEL };
  }
  if (raw.status === "unavailable" && (raw.reason === "no_weight" || raw.reason === "no_effort")) {
    return { status: "unavailable", reason: raw.reason, totalKcal: null, activeKcal: null, model: CALORIE_MODEL };
  }
  return null;
}

/** A history entry, or null when it cannot be used (no valid id, dates or summary). Only known fields are kept. */
export function sanitizeHistoryEntry(raw: unknown): HiitHistoryEntry | null {
  if (!isRecord(raw) || raw.v !== 1) return null;
  const { id, startedAt, finishedAt } = raw;
  if (!isHiitSessionId(id) || id.length > MAX_ID_LENGTH) return null;
  if (!isDateMs(startedAt) || !isDateMs(finishedAt) || finishedAt < startedAt) return null;
  const summary = sanitizeSummary(raw.summary);
  if (!summary) return null;
  const settings = sanitizeSettings(raw.settings);
  return {
    v: 1,
    id,
    startedAt,
    finishedAt,
    // The format of the settings, so the two can never disagree
    format: settings.format,
    settings,
    summary,
    catalog: sanitizeCatalog(raw.catalog),
    kcal: sanitizeCalories(raw.kcal),
    rating: sanitizeRating(raw.rating),
    saveStatus: typeof raw.saveStatus === "string" && (SAVE_STATUSES as readonly string[]).includes(raw.saveStatus)
      ? (raw.saveStatus as HiitSaveStatus)
      : "failed",
    ...(raw.ratingPending === true ? { ratingPending: true as const } : {}),
  };
}

function sortHistory(entries: HiitHistoryEntry[]): HiitHistoryEntry[] {
  const seen = new Set<string>();
  const unique: HiitHistoryEntry[] = [];
  for (const entry of entries) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    unique.push(entry);
  }
  // Stable sort: entries finished at the same instant keep their stored order
  return unique.sort((a, b) => b.finishedAt - a.finishedAt).slice(0, HIIT_HISTORY_MAX);
}

// ---------------------------------------------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------------------------------------------

/** window.localStorage, or null on the server or when the browser blocks it (reading the property can throw). */
export function browserLocalStorage(): KeyValueStorage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function createHiitStorage(storage: () => KeyValueStorage | null = browserLocalStorage): HiitStorage {
  const readJson = (key: string): unknown => {
    try {
      const text = storage()?.getItem(key);
      return typeof text === "string" ? JSON.parse(text) : null;
    } catch {
      // Blocked storage or corrupted JSON: nothing usable
      return null;
    }
  };

  const writeJson = (key: string, value: unknown): boolean => {
    try {
      const target = storage();
      if (!target) return false;
      target.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  };

  const readHistory = (): HiitHistoryEntry[] => {
    const raw = readJson(HIIT_HISTORY_KEY);
    if (!Array.isArray(raw)) return [];
    const entries: HiitHistoryEntry[] = [];
    for (const item of raw) {
      const entry = sanitizeHistoryEntry(item);
      if (entry) entries.push(entry);
    }
    return sortHistory(entries);
  };

  const writeHistory = (entries: HiitHistoryEntry[], mustKeep: string): boolean => {
    const sorted = sortHistory(entries);
    if (writeJson(HIIT_HISTORY_KEY, sorted)) return true;
    // Storage full: keep the entry being written, the most recent ones, and the entries that still carry data not on the
    // server (a failed save is retried from its entry only; a pending feeling is sent from it) rather than failing the write
    const unsynced = (entry: HiitHistoryEntry) => entry.saveStatus === "failed" || entry.ratingPending === true;
    const kept = sorted.filter((entry, index) => entry.id === mustKeep || index < 5 || unsynced(entry));
    if (writeJson(HIIT_HISTORY_KEY, kept)) return true;
    return writeJson(
      HIIT_HISTORY_KEY,
      sorted.filter((entry, index) => entry.id === mustKeep || index < 5),
    );
  };

  return {
    readSettings(options) {
      const raw = readJson(HIIT_SETTINGS_KEY);
      // An array is an object too, but never settings: treated as missing rather than turned into defaults
      return isRecord(raw) && !Array.isArray(raw) ? sanitizeSettings(raw, options) : null;
    },

    writeSettings(settings) {
      return writeJson(HIIT_SETTINGS_KEY, sanitizeSettings(settings));
    },

    readActive() {
      return sanitizeRun(readJson(HIIT_ACTIVE_KEY));
    },

    writeActive(run) {
      return writeJson(HIIT_ACTIVE_KEY, run);
    },

    clearActive() {
      try {
        const target = storage();
        if (!target) return false;
        target.removeItem(HIIT_ACTIVE_KEY);
        return true;
      } catch {
        return false;
      }
    },

    readHistory,

    findHistory(id) {
      return readHistory().find((entry) => entry.id === id) ?? null;
    },

    pushHistory(entry) {
      const clean = sanitizeHistoryEntry(entry);
      if (!clean) return false;
      const others = readHistory().filter((item) => item.id !== clean.id);
      return writeHistory([clean, ...others], clean.id);
    },

    updateHistory(id, patch) {
      const entries = readHistory();
      const index = entries.findIndex((entry) => entry.id === id);
      if (index < 0) return false;
      const merged = sanitizeHistoryEntry({ ...entries[index], ...patch });
      if (!merged) return false;
      entries[index] = merged;
      return writeHistory(entries, id);
    },

    removeHistory(id) {
      const entries = readHistory();
      const kept = entries.filter((entry) => entry.id !== id);
      if (kept.length === entries.length) return true;
      return writeJson(HIIT_HISTORY_KEY, kept);
    },
  };
}

const GLOBAL_KEY = "__sahafitHiitStorage";

/** The page's HIIT storage (window.localStorage). */
export function getHiitStorage(): HiitStorage {
  const holder = globalThis as typeof globalThis & { [GLOBAL_KEY]?: HiitStorage };
  let storage = holder[GLOBAL_KEY];
  if (!storage) {
    storage = createHiitStorage();
    holder[GLOBAL_KEY] = storage;
  }
  return storage;
}
