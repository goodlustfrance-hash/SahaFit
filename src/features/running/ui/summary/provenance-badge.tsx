"use client";

import { useI18n } from "locales/client";

import type { ProvenanceKind } from "./metric-provenance";

import { cn } from "@/shared/lib/utils";

const STYLES: Record<ProvenanceKind, string> = {
  measured: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  estimated: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  partial: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  manual: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300",
  unavailable: "bg-slate-200 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300",
};

export function ProvenanceBadge({ kind, className }: { kind: ProvenanceKind; className?: string }) {
  const t = useI18n();
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide", STYLES[kind], className)}>
      {t(`running_history.provenance.${kind}`)}
    </span>
  );
}
