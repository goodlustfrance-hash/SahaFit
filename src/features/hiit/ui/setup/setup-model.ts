/**
 * Pure rules of the HIIT setup screen: how each choice changes the settings, and what the move list and totals show.
 *
 * Invariants kept after every change (the screen never shows a list the timer would read differently):
 * - the settings are sanitized (sanitizeSettings: Tabata forced to 20/10/8, numbers clamped to their ranges);
 * - the moves are known catalog moves allowed by the level, equipment and low impact option, as many as the exercise mode
 *   reads (moveCountFor), never the same move twice in a row: adaptMoves keeps the user's choices that still fit.
 * Random seeds are passed in, so every rule is deterministic under test.
 * Presets and defaults are written by SahaFit's development team and are not yet validated by a coach.
 */
import { applyPreset, defaultSettings, HIIT_PRESETS, sanitizeSettings, TABATA } from "../../model/settings";
import { compilePlan } from "../../model/plan";
import { isHiitMoveKey } from "../../model/hiit-moves";
import { adaptMoves, generateMoves, moveCountFor, swapCandidates } from "../../model/circuit";

import type { ExerciseMode, HiitEquipment, HiitFormat, HiitLevel, HiitSettings } from "../../model/types";
import type { HiitPresetId } from "../../model/settings";

/** Above this planned duration the setup asks to check the settings (a mis-tap on a stepper, not a ban). */
export const LONG_SESSION_MS = 90 * 60_000;

/** The HIIT timing the user had, restored when coming back from Tabata (which forces its own values). */
export interface HiitTimingMemory {
  workS: number;
  restS: number;
  rounds: number;
  blocks: number;
  blockRestS: number;
}

export type TimingField = keyof HiitTimingMemory;

const CLASSIC = HIIT_PRESETS.find((preset) => preset.id === "classic") ?? HIIT_PRESETS[0];

/** Default exercise mode of a format: classic Tabata keeps one move per block, a HIIT session cycles through a circuit. */
const defaultModeFor = (format: HiitFormat): ExerciseMode => (format === "tabata" ? "single" : "circuit");

const sanitize = (settings: unknown) => sanitizeSettings(settings, { isKnownMove: isHiitMoveKey });

/** Moves fitted to the settings (kept when they still fit, completed or replaced otherwise). */
export function withFittedMoves(settings: HiitSettings, seed: number): HiitSettings {
  const clean = sanitize(settings);
  return { ...clean, moves: adaptMoves(clean, seed) };
}

/** The HIIT timing to remember from settings (the classic preset while the settings are Tabata). */
export function timingMemoryOf(settings: HiitSettings, previous?: HiitTimingMemory): HiitTimingMemory {
  if (settings.format === "hiit") {
    const { workS, restS, rounds, blocks, blockRestS } = settings;
    return { workS, restS, rounds, blocks, blockRestS };
  }
  return previous ?? { workS: CLASSIC.workS, restS: CLASSIC.restS, rounds: CLASSIC.rounds, blocks: 1, blockRestS: 60 };
}

/**
 * Settings the setup opens with: the stored ones (or the defaults), sanitized against the catalog, with a move list that
 * fits. `stored` may be anything read from storage.
 */
export function initialSettings(stored: unknown, seed: number): HiitSettings {
  const base = stored === null || stored === undefined ? defaultSettings() : sanitize(stored);
  return withFittedMoves(base, seed);
}

/** Switches the format; Tabata forces 20/10/8, HIIT gets back the timing it had (`memory`). */
export function changeFormat(settings: HiitSettings, format: HiitFormat, memory: HiitTimingMemory, seed: number): HiitSettings {
  if (settings.format === format) return settings;
  const next =
    format === "tabata"
      ? { ...settings, format, workS: TABATA.workS, restS: TABATA.restS, rounds: TABATA.rounds }
      : { ...settings, format, ...memory };
  return withFittedMoves({ ...next, exerciseMode: defaultModeFor(format) } as HiitSettings, seed);
}

/** Applies a HIIT preset (switching to HIIT when needed); every value stays editable. */
export function changePreset(settings: HiitSettings, presetId: HiitPresetId, seed: number): HiitSettings {
  const switching = settings.format !== "hiit";
  const next = applyPreset(switching ? { ...settings, exerciseMode: defaultModeFor("hiit") } : settings, presetId);
  return withFittedMoves(next, seed);
}

/** One stepper value; the number of moves follows the blocks (and the rounds of a circuit). */
export function changeTiming(settings: HiitSettings, field: TimingField, value: number, seed: number): HiitSettings {
  if (!Number.isFinite(value)) return settings;
  return withFittedMoves({ ...settings, [field]: value }, seed);
}

/**
 * Changes the level. The warm-up follows the level default (3 min for a beginner, none otherwise) only while it still
 * has the default of the previous level: a warm-up the user picked is kept.
 */
export function changeLevel(settings: HiitSettings, level: HiitLevel, seed: number): HiitSettings {
  if (settings.level === level) return settings;
  const warmupS = settings.warmupS === defaultSettings(settings.level).warmupS ? defaultSettings(level).warmupS : settings.warmupS;
  return withFittedMoves({ ...settings, level, warmupS }, seed);
}

/**
 * Adds or removes an equipment. Adding one proposes a new list (the generator makes sure the new equipment is used:
 * someone who selects a kettlebell expects to swing it); removing one only replaces the moves that needed it.
 */
export function toggleEquipment(settings: HiitSettings, equipment: HiitEquipment, seed: number): HiitSettings {
  const has = settings.equipment.includes(equipment);
  if (has) return withFittedMoves({ ...settings, equipment: settings.equipment.filter((item) => item !== equipment) }, seed);
  const clean = sanitize({ ...settings, equipment: [...settings.equipment, equipment] });
  return { ...clean, moves: generateMoves(clean, seed) };
}

export function changeLowImpact(settings: HiitSettings, lowImpact: boolean, seed: number): HiitSettings {
  return withFittedMoves({ ...settings, lowImpact }, seed);
}

export function changeMode(settings: HiitSettings, exerciseMode: ExerciseMode, seed: number): HiitSettings {
  return withFittedMoves({ ...settings, exerciseMode }, seed);
}

/** A new proposal of moves for the same settings. */
export function regenerateMoves(settings: HiitSettings, seed: number): HiitSettings {
  const clean = sanitize(settings);
  let moves = generateMoves(clean, seed);
  // A new proposal should look new: a few more seeds when the draw gave back the same list
  for (let attempt = 1; attempt < 4 && moves.join() === clean.moves.join(); attempt++) moves = generateMoves(clean, seed + attempt * 7919);
  return { ...clean, moves };
}

/** Replaces the move at `index` with `key`, only when it is one of the compatible candidates. */
export function swapMove(settings: HiitSettings, index: number, key: string): HiitSettings {
  if (!swapCandidates(settings, index).includes(key)) return settings;
  const moves = [...settings.moves];
  moves[index] = key;
  return { ...settings, moves };
}

/** Options (prepare, warm-up, cool-down, cues) that do not change the moves. */
export function changeOption(
  settings: HiitSettings,
  patch: Partial<Pick<HiitSettings, "prepareS" | "warmupS" | "cooldownS" | "sound" | "voice" | "vibration">>,
): HiitSettings {
  return { ...sanitize({ ...settings, ...patch }), moves: settings.moves };
}

/** Where a move of the list is used, for its label. */
export type MoveSlot = { kind: "block"; block: number } | { kind: "block_slot"; block: number; slot: 1 | 2 } | { kind: "circuit"; position: number };

export function moveSlot(settings: Pick<HiitSettings, "exerciseMode" | "rounds">, index: number): MoveSlot {
  // Alternate with one round per block reads one move per block (moveFor): labelled like single
  if (settings.exerciseMode === "single" || (settings.exerciseMode === "alternate" && settings.rounds <= 1)) {
    return { kind: "block", block: index + 1 };
  }
  if (settings.exerciseMode === "alternate") return { kind: "block_slot", block: Math.floor(index / 2) + 1, slot: index % 2 === 0 ? 1 : 2 };
  return { kind: "circuit", position: index + 1 };
}

/** Planned duration and work time of the settings (what the Start button will run). */
export function plannedTotals(settings: HiitSettings): { totalMs: number; workMs: number; long: boolean } {
  const plan = compilePlan(settings);
  return { totalMs: plan.totalMs, workMs: plan.workMs, long: plan.totalMs > LONG_SESSION_MS };
}

/** Whether the list has the number of moves the exercise mode reads (a list being fixed is not startable yet). */
export function hasFullMoveList(settings: HiitSettings): boolean {
  return settings.moves.length > 0 && settings.moves.length === moveCountFor(settings) && settings.moves.every(isHiitMoveKey);
}

/** A fresh random seed for the generator (the draw only needs variety, not security). */
export function randomSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff);
}
