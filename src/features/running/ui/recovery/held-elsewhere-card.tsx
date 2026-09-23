"use client";

import { useState } from "react";
import { Loader2, MonitorSmartphone, RotateCw } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { useModeLabel } from "../use-mode-label";
import { secondaryButtonClass } from "../styles";
import { useRunRecoveryStore } from "../../service/run-recovery-store";

import type { RunSessionHeader } from "../../model/types";

import { cn } from "@/shared/lib/utils";

/**
 * A run of this owner is recording in another tab or window of this browser (it holds the run's Web Lock): one
 * recording at a time, so this page shows it instead of the setup and offers no start. The recovery store checks the
 * list again on its own (page visible again, polling while such a run exists); the button checks at once.
 */
export function HeldElsewhereCard({ runs, ownerId }: { runs: readonly RunSessionHeader[]; ownerId: string | null }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const modeLabel = useModeLabel();
  const [checking, setChecking] = useState(false);

  const checkAgain = () => {
    if (checking) return;
    setChecking(true);
    void useRunRecoveryStore
      .getState()
      .refresh(ownerId)
      .finally(() => setChecking(false));
  };

  return (
    <article className="overflow-hidden rounded-3xl border-2 border-amber-500/60 bg-white shadow-lg dark:bg-slate-800/60" role="status">
      <div className="flex items-start gap-3 bg-amber-500/10 p-4">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-amber-500 text-amber-950">
          <MonitorSmartphone aria-hidden className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-black text-slate-900 dark:text-white">{t("running.elsewhere.title")}</h2>
          <ul className="mt-1 space-y-0.5">
            {runs.map((header) => {
              const date = new Date(header.summary?.startedAt ?? header.createdAt);
              return (
                <li className="text-sm text-slate-600 dark:text-slate-300" key={header.id}>
                  {modeLabel(header.config.mode)} ·{" "}
                  {t("running.recovery.started", {
                    date: date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", numberingSystem: "latn" }),
                    time: date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", numberingSystem: "latn" }),
                  })}
                  {header.ownerId === null && ` · ${t("running.recovery.guest")}`}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <div className="space-y-3 p-4">
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t("running.elsewhere.text")}</p>
        <button className={cn(secondaryButtonClass, "w-full")} disabled={checking} onClick={checkAgain} type="button">
          {checking ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <RotateCw aria-hidden className="h-5 w-5" />}
          {t("running.elsewhere.check_again")}
        </button>
      </div>
    </article>
  );
}
