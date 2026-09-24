"use client";

import type { LucideIcon } from "lucide-react";

import { cn } from "@/shared/lib/utils";

interface ToggleRowProps {
  checked: boolean;
  hint: string;
  icon: LucideIcon;
  label: string;
  onChange(checked: boolean): void;
}

/** A labelled switch row (56 px high): the whole row is the touch target. */
export function ToggleRow({ checked, hint, icon: Icon, label, onChange }: ToggleRowProps) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
      <Icon aria-hidden className={cn("h-5 w-5 flex-none", checked ? "text-amber-500" : "text-slate-400")} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-slate-900 dark:text-white">{label}</span>
        <span className="block text-xs leading-snug text-slate-500 dark:text-slate-400">{hint}</span>
      </span>
      <input checked={checked} className="toggle toggle-warning flex-none" onChange={(event) => onChange(event.target.checked)} type="checkbox" />
    </label>
  );
}
