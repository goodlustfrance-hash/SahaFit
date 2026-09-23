"use client";

import { CircleCheck, CloudUpload, LogIn, Smartphone, TriangleAlert } from "lucide-react";
import { useI18n } from "locales/client";

import type { SyncState } from "../../model/types";

import { cn } from "@/shared/lib/utils";

const STYLES: Record<SyncState, string> = {
  local: "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200",
  pending: "border-amber-400/60 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300",
  synced: "border-emerald-400/60 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300",
  error: "border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300",
  auth_required: "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300",
};

const ICONS = {
  local: Smartphone,
  pending: CloudUpload,
  synced: CircleCheck,
  error: TriangleAlert,
  auth_required: LogIn,
} as const;

interface SyncBadgeProps {
  state: SyncState;
  className?: string;
  /** Icon only (the label stays available to screen readers and as a tooltip). */
  compact?: boolean;
}

/** «Enregistrée sur cet appareil», «Synchronisation en attente», «Synchronisée» (plus the error cases). */
export function SyncBadge({ state, className, compact = false }: SyncBadgeProps) {
  const t = useI18n();
  const label = t(`running_history.sync.${state}`);
  const Icon = ICONS[state];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border text-xs font-semibold",
        compact ? "h-7 w-7 justify-center" : "px-2.5 py-1",
        STYLES[state],
        className,
      )}
      title={label}
    >
      <Icon aria-hidden className="h-3.5 w-3.5 flex-none" />
      {compact ? <span className="sr-only">{label}</span> : <span>{label}</span>}
    </span>
  );
}
