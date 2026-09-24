"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, MonitorSmartphone, RotateCw } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { secondaryButtonClass } from "../styles";
import { useFormatLabel } from "../labels";
import { getHiitController } from "../../service/hiit-controller";

import type { HiitElsewhere } from "../../service/hiit-controller";

import { cn } from "@/shared/lib/utils";

/** How long the "Check again" spinner stays at least: the lock answer comes within a few ms, a flash would read as nothing. */
const MIN_CHECK_MS = 400;
/**
 * A tab closed from the tab strip releases its lock without writing anything (no storage event), and a window side by
 * side never becomes "visible" again: checked on this rhythm while the card shows (same as the running module).
 */
const POLL_MS = 5000;

/**
 * The stored session runs in another tab or window of this browser (that page holds its Web Lock): one session at a
 * time, so this page shows it instead of the setup and offers no start. The controller checks again on its own when the
 * page becomes visible, or when that tab writes the session; the card also checks every few seconds while the page is
 * visible, and the button checks at once (e.g. that tab was just closed).
 */
export function HiitElsewhereCard({ elsewhere }: { elsewhere: HiitElsewhere }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const formatLabel = useFormatLabel();
  const [checking, setChecking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") getHiitController().recheck();
    }, POLL_MS);
    return () => {
      clearInterval(poll);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const checkAgain = () => {
    if (checking) return;
    setChecking(true);
    getHiitController().recheck();
    timer.current = setTimeout(() => setChecking(false), MIN_CHECK_MS);
  };

  const date = new Date(elsewhere.startedAt);
  return (
    <article className="overflow-hidden rounded-3xl border-2 border-amber-500/60 bg-white shadow-lg dark:bg-slate-800/60" role="status">
      <div className="flex items-start gap-3 bg-amber-500/10 p-4">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-amber-500 text-amber-950">
          <MonitorSmartphone aria-hidden className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-black text-slate-900 dark:text-white">{t("hiit.elsewhere.title")}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {formatLabel(elsewhere.format)} ·{" "}
            {t("hiit.recovery.started", {
              date: date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", numberingSystem: "latn" }),
              time: date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", numberingSystem: "latn" }),
            })}
          </p>
        </div>
      </div>
      <div className="space-y-3 p-4">
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t("hiit.elsewhere.text")}</p>
        {/* aria-disabled, not disabled: a disabled button drops the keyboard focus to the page while it checks */}
        <button aria-disabled={checking} className={cn(secondaryButtonClass, "w-full")} onClick={checkAgain} type="button">
          {checking ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <RotateCw aria-hidden className="h-5 w-5" />}
          {t("hiit.elsewhere.check_again")}
        </button>
      </div>
    </article>
  );
}
