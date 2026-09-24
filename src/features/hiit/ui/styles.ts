import { cn } from "@/shared/lib/utils";

/**
 * Shared class names of the HIIT screens: a copy of the running module's styles (src/features/running/ui/styles.ts), kept
 * here so the two modules can evolve their look separately without one UI importing the other's styles.
 */

export const sectionClass = "rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60";

export const legendClass = "mb-2 text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400";

export const hintClass = "text-xs leading-relaxed text-slate-500 dark:text-slate-400";

/** Pill button of a choice group (48 px high touch target). */
export const chipClass = (selected: boolean) =>
  cn(
    "inline-flex min-h-12 shrink-0 items-center justify-center rounded-full border px-4 text-sm font-semibold transition-colors",
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500",
    selected
      ? "border-amber-500 bg-amber-500 text-amber-950"
      : "border-slate-300 text-slate-700 hover:border-amber-400 dark:border-slate-600 dark:text-slate-200",
  );

export const primaryButtonClass =
  "flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-5 text-lg font-bold text-amber-950 shadow-md transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 rtl:bg-gradient-to-l";

export const secondaryButtonClass =
  "flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-300 px-4 font-semibold text-slate-800 transition hover:border-amber-400 disabled:opacity-60 dark:border-slate-600 dark:text-slate-100";

export const inputClass =
  "min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30 dark:border-slate-600 dark:bg-slate-900 dark:text-white";

/** Square icon button (48 px touch target), e.g. the stepper buttons and the swap button of a move. */
export const iconButtonClass =
  "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-700 transition hover:border-amber-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:text-slate-100";
