"use client";

import { Smartphone } from "lucide-react";
import { useI18n } from "locales/client";

import { cn } from "@/shared/lib/utils";

/**
 * The limit of the web version, shown before every session: a locked screen or another app in front can stop the beeps
 * and the voice of a web page (the timer stays exact: it is computed from the clock). The French text is the exact
 * wording asked by the owner.
 */
export function HiitWebNotice({ className, compact = false }: { className?: string; compact?: boolean }) {
  const t = useI18n();
  return (
    <div
      className={cn(
        "flex gap-3 rounded-2xl border border-amber-400/60 bg-amber-50 p-4 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100",
        compact && "p-3 text-sm",
        className,
      )}
      role="note"
    >
      <Smartphone aria-hidden className="mt-0.5 h-5 w-5 flex-none text-amber-600 dark:text-amber-400" />
      <p className="leading-relaxed">{t("hiit.web_notice")}</p>
    </div>
  );
}
