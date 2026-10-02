"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, ChevronRight } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import type { AiSignalKind, AiSignalSeverity, AiSignalStatus } from "@prisma/client";

import { cn } from "@/shared/lib/utils";
import { formatDate } from "@/shared/lib/date";
import { releaseNotes } from "@/features/release-notes/model/notes";
import { PushToggle } from "@/features/push/ui/push-toggle";
import { PremiumLockCard } from "@/features/billing/ui/premium-lock";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface BellItem {
  id: string;
  kind: AiSignalKind;
  severity: AiSignalSeverity;
  status: AiSignalStatus;
  summary: string;
  updatedAt: string;
  member: string;
}

interface BellState {
  role: "admin" | "coach";
  /** A coach without a coach plan in force: no student alerts, the coach plans instead */
  locked?: boolean;
  open: number;
  href: string;
  items: BellItem[];
}

/** New alerts reach the bell within this delay while the app is open (and at once when the page gets the focus back) */
const REFRESH_MS = 60_000;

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
 * The header bell of coaches and admins: a red count of the student alerts still to handle, the latest ones in the
 * panel (a "new" mark on those that came since the bell was last opened), and the app's news below. A coach without a
 * coach plan in force gets the coach plans offer instead of the alerts.
 */
export function AlertsBell({ userId }: { userId: string }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [state, setState] = useState<BellState | null>(null);
  const [open, setOpen] = useState(false);
  const [seenAt, setSeenAt] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as BellState | { role: "member" };
      setState(data.role === "member" ? null : (data as BellState));
    } catch {
      // Offline: the bell keeps what it had
    }
  }, []);

  useEffect(() => {
    setSeenAt(readSeen(userId));
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, REFRESH_MS);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh, userId]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      void refresh();
    } else {
      // What was on screen counts as seen once the panel closes (the "new" marks stay while it is open)
      const now = Date.now();
      setSeenAt(now);
      try {
        localStorage.setItem(seenKey(userId), String(now));
      } catch {
        // Storage blocked: the marks come back next time
      }
    }
  };

  const openCount = state?.open ?? 0;
  const locked = state?.locked === true;
  const dateFormat = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogTrigger asChild>
        <div className="tooltip tooltip-bottom z-10" data-tip={t("coach_alerts.bell_label")}>
          <div className="relative">
            <Button
              aria-label={openCount ? `${t("coach_alerts.bell_label")} (${openCount})` : t("coach_alerts.bell_label")}
              className="rounded-full hover:bg-slate-200"
              size="small"
              variant="ghost"
            >
              <Bell className="h-6 w-6 text-amber-500 dark:text-amber-400" />
            </Button>
            {openCount > 0 && (
              <span className="pointer-events-none absolute -end-0.5 -top-0.5 min-w-5 rounded-full bg-red-600 px-1 text-center text-[11px] font-bold leading-5 text-white ring-2 ring-base-100 dark:ring-black">
                {openCount > 9 ? "9+" : openCount}
              </span>
            )}
          </div>
        </div>
      </DialogTrigger>
      <DialogContent className="max-h-[75vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("coach_alerts.bell_title")}</DialogTitle>
        </DialogHeader>

        {!locked && <PushToggle />}

        <section className="space-y-2">
          <h3 className="text-sm font-bold uppercase tracking-wide text-base-content/60">
            {state?.role === "admin" ? t("coach_alerts.bell_section_admin") : t("coach_alerts.bell_section_coach")}
            {openCount > 0 && <span className="ms-2 rounded-full bg-red-600 px-2 py-0.5 text-[11px] text-white">{t("coach_alerts.card_open", { n: openCount })}</span>}
          </h3>
          {locked && (
            // Its button opens the offers page: the panel closes with it, as with the alert links
            <div onClick={(event) => (event.target as HTMLElement).closest("a") && handleOpenChange(false)}>
              <PremiumLockCard feature="coach" />
            </div>
          )}
          {!locked && (!state || state.items.length === 0) && (
            <p className="rounded-xl bg-base-200/60 p-3 text-sm text-base-content/70">{t("coach_alerts.bell_empty")}</p>
          )}
          {!locked && state && state.items.length > 0 && (
            <ul className="space-y-2">
              {state.items.map((item) => {
                const isNew = new Date(item.updatedAt).getTime() > seenAt;
                return (
                  <li key={item.id}>
                    <Link
                      className="flex min-w-0 gap-3 rounded-xl border border-base-300 p-3 transition-colors hover:border-amber-400"
                      href={state.href}
                      onClick={() => handleOpenChange(false)}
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
          {state && !locked && (
            <Link
              className="flex items-center justify-center gap-1 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-amber-950"
              href={state.href}
              onClick={() => handleOpenChange(false)}
            >
              {t("coach_alerts.bell_see_all")}
              <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
            </Link>
          )}
        </section>

        {/* The app's news, which this bell shows to everyone else */}
        <details className="mt-2 border-t border-base-300 pt-3">
          <summary className="cursor-pointer text-sm font-bold uppercase tracking-wide text-base-content/60">{t("coach_alerts.bell_news")}</summary>
          <div className="mt-2 space-y-3">
            {releaseNotes.map((note) => (
              <div className="border-b pb-2 last:border-b-0" key={note.date}>
                <div className="text-xs text-muted-foreground">{formatDate(note.date, locale)}</div>
                {/* Trusted translation strings with simple markup, as in the release notes dialog */}
                <div className="mb-1 font-semibold" dangerouslySetInnerHTML={{ __html: t(note.titleKey as keyof typeof t) }} />
                <div className="text-sm" dangerouslySetInnerHTML={{ __html: t(note.contentKey as keyof typeof t) }} />
              </div>
            ))}
          </div>
        </details>
      </DialogContent>
    </Dialog>
  );
}
