import { BLOCK_NOTES } from "./generator-texts";

/** Part of a session an exercise belongs to: warm-up, the work of the day, or cool-down. */
export type ExerciseBlock = "warmup" | "main" | "cooldown";

const BLOCK_BY_NOTE = new Map<string, ExerciseBlock>(
  (Object.entries(BLOCK_NOTES) as Array<[Exclude<ExerciseBlock, "main">, Record<string, string>]>).flatMap(([block, notes]) =>
    Object.values(notes).map((note) => [note, block] as const),
  ),
);

/**
 * The block of a program exercise from its note: generated sessions write the warm-up and cool-down notes (in every
 * language), everything else — other programs, notes edited by a coach — is the work of the day.
 */
export function exerciseBlockOf(instructions: string | null | undefined): ExerciseBlock {
  return (instructions && BLOCK_BY_NOTE.get(instructions.trim())) || "main";
}
