/**
 * Settings of a Cardio HIIT / Tabata session: limits, presets, defaults and sanitizing.
 *
 * Settings come from localStorage and from the setup screen, so every read goes through `sanitizeSettings`, which never
 * throws: a corrupted or older value becomes a valid one (numbers clamped as integers, unknown values replaced by the
 * default), and Tabata always gets its fixed 20 s / 10 s / 8 rounds. The move catalog is not imported here (it is a
 * separate module owned by the generator): unknown move keys are dropped only when the caller passes `isKnownMove`.
 *
 * Presets and defaults are written by SahaFit's development team and are not yet validated by a coach.
 */
import type { ExerciseMode, HiitEquipment, HiitFormat, HiitLevel, HiitSettings } from "./types";

export interface SettingRange {
  min: number;
  max: number;
  /** Step of the setup steppers (sanitizing does not snap to it, so a preset value is never altered). */
  step: number;
}

/** Ranges of the numeric settings, in seconds for durations. */
export const LIMITS = {
  workS: { min: 10, max: 300, step: 5 },
  restS: { min: 0, max: 300, step: 5 },
  rounds: { min: 1, max: 50, step: 1 },
  blocks: { min: 1, max: 10, step: 1 },
  blockRestS: { min: 0, max: 600, step: 15 },
  tabataBlocks: { min: 1, max: 6, step: 1 },
  tabataBlockRestS: { min: 30, max: 180, step: 15 },
} as const satisfies Record<string, SettingRange>;

/** The Tabata protocol: fixed work, rest and rounds per block. */
export const TABATA = { workS: 20, restS: 10, rounds: 8, defaultBlockRestS: 60 } as const;

/** Options offered as chips; a stored value is snapped to the nearest one. */
export const PREPARE_OPTIONS_S = [0, 5, 10, 15] as const;
export const WARMUP_OPTIONS_S = [0, 120, 180, 300] as const;
export const COOLDOWN_OPTIONS_S = [0, 120, 180, 300] as const;

export const DEFAULT_PREPARE_S = 10;
/** A beginner gets a 3 min warm-up by default, the other levels none (they can still pick one). */
export const BEGINNER_WARMUP_S = 180;
export const DEFAULT_BLOCK_REST_S = 60;

/** Upper bound of the move list (the circuit mode never proposes more than 6, alternate 2 × 10 blocks). */
export const MAX_MOVES = 50;
/**
 * Shape of a move key: letters, digits, "_" and "-", starting with a letter or a digit. It also keeps keys such as
 * "__proto__" out of the catalog snapshot, which is a plain object indexed by key.
 */
export const MOVE_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export const HIIT_FORMATS: readonly HiitFormat[] = ["tabata", "hiit"];
export const HIIT_LEVELS: readonly HiitLevel[] = ["beginner", "intermediate", "advanced"];
/** Canonical order of the equipment chips (sanitized lists follow it). */
export const HIIT_EQUIPMENT: readonly HiitEquipment[] = ["rope", "kettlebell"];
export const EXERCISE_MODES: readonly ExerciseMode[] = ["single", "alternate", "circuit"];

export type HiitPresetId = "discovery" | "classic" | "intense" | "extreme";

export interface HiitPreset {
  id: HiitPresetId;
  workS: number;
  restS: number;
  rounds: number;
}

/** HIIT presets (work / rest × rounds per block); every value stays editable after picking one. */
export const HIIT_PRESETS: readonly HiitPreset[] = [
  { id: "discovery", workS: 20, restS: 40, rounds: 8 },
  { id: "classic", workS: 30, restS: 30, rounds: 10 },
  { id: "intense", workS: 40, restS: 20, rounds: 10 },
  { id: "extreme", workS: 45, restS: 15, rounds: 12 },
];

/** Values a HIIT setting falls back to when it is missing: the "classic" preset. */
const HIIT_FALLBACK = HIIT_PRESETS[1];

export type SettingsRanges = Record<"workS" | "restS" | "rounds" | "blocks" | "blockRestS", SettingRange>;

/** Ranges of the steppers for a format (Tabata work, rest and rounds are fixed: min = max). */
export function rangesFor(format: HiitFormat): SettingsRanges {
  if (format === "tabata") {
    return {
      workS: { min: TABATA.workS, max: TABATA.workS, step: 1 },
      restS: { min: TABATA.restS, max: TABATA.restS, step: 1 },
      rounds: { min: TABATA.rounds, max: TABATA.rounds, step: 1 },
      blocks: LIMITS.tabataBlocks,
      blockRestS: LIMITS.tabataBlockRestS,
    };
  }
  return {
    workS: LIMITS.workS,
    restS: LIMITS.restS,
    rounds: LIMITS.rounds,
    blocks: LIMITS.blocks,
    blockRestS: LIMITS.blockRestS,
  };
}

/** Default settings: one Tabata block, no moves yet (the generator fills them). */
export function defaultSettings(level: HiitLevel = "intermediate"): HiitSettings {
  const safeLevel = HIIT_LEVELS.includes(level) ? level : "intermediate";
  return {
    v: 1,
    format: "tabata",
    workS: TABATA.workS,
    restS: TABATA.restS,
    rounds: TABATA.rounds,
    blocks: 1,
    blockRestS: DEFAULT_BLOCK_REST_S,
    prepareS: DEFAULT_PREPARE_S,
    warmupS: safeLevel === "beginner" ? BEGINNER_WARMUP_S : 0,
    cooldownS: 0,
    level: safeLevel,
    equipment: [],
    lowImpact: false,
    exerciseMode: "single",
    moves: [],
    sound: true,
    voice: true,
    vibration: true,
  };
}

export interface SanitizeOptions {
  /** When given, move keys it rejects are dropped (the caller checks them against the move catalog). */
  isKnownMove?: (key: string) => boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

function pickEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function clampInt(value: unknown, range: SettingRange, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(range.max, Math.max(range.min, Math.round(value)));
}

/** Nearest option (the smaller one on a tie), or the fallback for a value that is not a number. */
function snapToOption(value: unknown, options: readonly number[], fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  let best = options[0];
  for (const option of options) {
    if (Math.abs(option - value) < Math.abs(best - value)) best = option;
  }
  return best;
}

const pickBoolean = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

function sanitizeMoves(value: unknown, isKnownMove?: (key: string) => boolean): string[] {
  if (!Array.isArray(value)) return [];
  const moves: string[] = [];
  for (const item of value) {
    if (moves.length >= MAX_MOVES) break;
    if (typeof item !== "string") continue;
    const key = item.trim();
    if (!MOVE_KEY_PATTERN.test(key)) continue;
    if (isKnownMove && !safePredicate(isKnownMove, key)) continue;
    moves.push(key);
  }
  return moves;
}

/** A throwing predicate rejects the key instead of breaking the promise that sanitizing never throws. */
function safePredicate(predicate: (key: string) => boolean, key: string): boolean {
  try {
    return predicate(key) === true;
  } catch {
    return false;
  }
}

function sanitizeEquipment(value: unknown): HiitEquipment[] {
  if (!Array.isArray(value)) return [];
  return HIIT_EQUIPMENT.filter((equipment) => value.includes(equipment));
}

/**
 * Turns any value (parsed JSON, a partial object, garbage) into valid settings. Never throws.
 * Moves are kept in order when they are well-formed keys (and known, with `isKnownMove`); an empty list stays empty:
 * filling it is the generator's job (see `isStartable`).
 */
export function sanitizeSettings(raw: unknown, options: SanitizeOptions = {}): HiitSettings {
  const source = isRecord(raw) ? raw : {};
  const level = pickEnum(source.level, HIIT_LEVELS, "intermediate");
  const base = defaultSettings(level);
  const format = pickEnum(source.format, HIIT_FORMATS, base.format);

  const common = {
    v: 1 as const,
    format,
    prepareS: snapToOption(source.prepareS, PREPARE_OPTIONS_S, base.prepareS),
    warmupS: snapToOption(source.warmupS, WARMUP_OPTIONS_S, base.warmupS),
    cooldownS: snapToOption(source.cooldownS, COOLDOWN_OPTIONS_S, base.cooldownS),
    level,
    equipment: sanitizeEquipment(source.equipment),
    lowImpact: pickBoolean(source.lowImpact, base.lowImpact),
    // Tabata is classically one move per block; HIIT sessions usually cycle through a circuit
    exerciseMode: pickEnum(source.exerciseMode, EXERCISE_MODES, format === "tabata" ? "single" : "circuit"),
    moves: sanitizeMoves(source.moves, options.isKnownMove),
    sound: pickBoolean(source.sound, base.sound),
    voice: pickBoolean(source.voice, base.voice),
    vibration: pickBoolean(source.vibration, base.vibration),
  };

  if (format === "tabata") {
    return {
      ...common,
      workS: TABATA.workS,
      restS: TABATA.restS,
      rounds: TABATA.rounds,
      blocks: clampInt(source.blocks, LIMITS.tabataBlocks, base.blocks),
      blockRestS: clampInt(source.blockRestS, LIMITS.tabataBlockRestS, TABATA.defaultBlockRestS),
    };
  }
  return {
    ...common,
    workS: clampInt(source.workS, LIMITS.workS, HIIT_FALLBACK.workS),
    restS: clampInt(source.restS, LIMITS.restS, HIIT_FALLBACK.restS),
    rounds: clampInt(source.rounds, LIMITS.rounds, HIIT_FALLBACK.rounds),
    blocks: clampInt(source.blocks, LIMITS.blocks, base.blocks),
    blockRestS: clampInt(source.blockRestS, LIMITS.blockRestS, DEFAULT_BLOCK_REST_S),
  };
}

/** A session can start once it has at least one (well-formed, and known with `isKnownMove`) move. */
export function isStartable(settings: HiitSettings, isKnownMove?: (key: string) => boolean): boolean {
  return sanitizeSettings(settings, { isKnownMove }).moves.length > 0;
}

/** Applies a HIIT preset (switching to the HIIT format); the other settings are kept. */
export function applyPreset(settings: HiitSettings, presetId: HiitPresetId): HiitSettings {
  const preset = HIIT_PRESETS.find((candidate) => candidate.id === presetId);
  if (!preset) return sanitizeSettings(settings);
  return sanitizeSettings({ ...settings, format: "hiit", workS: preset.workS, restS: preset.restS, rounds: preset.rounds });
}

/** The preset the settings match exactly (to highlight its chip), or null. */
export function matchingPreset(settings: HiitSettings): HiitPresetId | null {
  if (settings.format !== "hiit") return null;
  const preset = HIIT_PRESETS.find(
    (candidate) => candidate.workS === settings.workS && candidate.restS === settings.restS && candidate.rounds === settings.rounds,
  );
  return preset ? preset.id : null;
}
