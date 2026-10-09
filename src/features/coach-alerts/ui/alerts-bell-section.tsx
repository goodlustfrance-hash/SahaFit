"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import type { AiSignalSeverity } from "@prisma/client";
import type { BellAlerts } from "@/features/notifications/model/bell";

import { cn } from "@/shared/lib/utils";
import { PremiumLockCard } from "@/features/billing/ui/premium-lock";

const SEVERITY_DOT: Record<AiSignalSeverity, string> = { info: "bg-sky-400", warning: "bg-amber-400", urgent: "bg-red-500" };

const seenKey = (userId: string) => `sahafit.alerts-seen.${userId}`;

function readSeen(userId: string): number {
  try {
    return Number(localStorage.getItem(seenKey(userId))) || 0;
  } catch {
    return 0;
  }
}

/**
 * When the bell was last closed, for the "new" marks of the student alerts: those that came since. What was on screen
 * counts as seen once the panel closes (the marks stay while it is open).
 */
export function useAlertsSeen(userId: string) {
  const [seenAt, setSeenAt] = useState(() => (typeof window === "undefined" ? 0 : readSeen(userId)));
  const markSeen = useCallback(() => {
    const now = Date.now();
    setSeenAt(now);
    try {
      localStorage.setItem(seenKey(userId), String(now));
    } catch {
      // Storage blocked: the marks come back next time
    }
  }, [userId]);
  return { seenAt, markSeen };
}

type StaffAlerts = Extract<BellAlerts, { role: "admin" | "coach" }>;

/**
 * The student alerts of coaches and admins in the bell, as they have always been: how many are still to handle, the
 * latest ones (a "new" mark on those that came since the bell was last opened) and the way to all of them. A coach
 * without a coach plan in force gets the coach plans offer instead.
 */
export function AlertsBellSection({ alerts, seenAt, onNavigate }: { alerts: StaffAlerts | null; seenAt: number; onNavigate: () => void }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const openCount = alerts?.open ?? 0;
  const locked = alerts?.locked === true;
  const dateFormat = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-bold uppercase tracking-wide text-base-content/60">
        {alerts?.role === "admin" ? t("coach_alerts.bell_section_admin") : t("coach_alerts.bell_section_coach")}
        {openCount > 0 && <span className="ms-2 rounded-full bg-red-600 px-2 py-0.5 text-[11px] text-white">{t("coach_alerts.card_open", { n: openCount })}</span>}
      </h3>
      {locked && (
        // Its button opens the offers page: the panel closes with it, as with the alert links
        <div onClick={(event) => (event.target as HTMLElement).closest("a") && onNavigate()}>
          <PremiumLockCard feature="coach" />
        </div>
      )}
      {!locked && (!alerts || alerts.items.length === 0) && (
        <p className="rounded-xl bg-base-200/60 p-3 text-sm text-base-content/70">{t("coach_alerts.bell_empty")}</p>
      )}
      {!locked && alerts && alerts.items.length > 0 && (
        <ul className="space-y-2">
          {alerts.items.map((item) => {
            const isNew = new Date(item.updatedAt).getTime() > seenAt;
            return (
              <li key={item.id}>
                <Link
                  className="flex min-w-0 gap-3 rounded-xl border border-base-300 p-3 transition-colors hover:border-amber-400"
                  href={alerts.href}
                  onClick={onNavigate}
                >
                  <span aria-hidden className={cn("mt-1.5 h-2.5 w-2.5 flex-none rounded-full", SEVERITY_DOT[item.severity])} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 text-sm font-bold">
                      {t(`coach_alerts.kind_${item.kind}`)} · {item.member}
                      {isNew && <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-black uppercase text-amber-950">{t("coach_alerts.bell_new")}</span>}
                    </span>
                    <span className="line-clamp-2 break-words text-sm text-base-content/80">{item.summary}</span>
                    <span className="text-xs text-base-content/60">
                      {dateFormat.format(new Date(item.updatedAt))}
                      {item.status === "acknowledged" && ` · ${t("coach_alerts.filter_acknowledged")}`}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {alerts && !locked && (
        <Link
          className="flex items-center justify-center gap-1 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-amber-950"
          href={alerts.href}
          onClick={onNavigate}
        >
          {t("coach_alerts.bell_see_all")}
          <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
        </Link>
      )}
    </section>
  );
}
