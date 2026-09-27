"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Bug, CheckCheck, Eye, HeartCrack, MessageSquareQuote, RotateCcw, ShieldAlert, Utensils, Zap } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { setSignalStatusAction } from "../actions/signal-status.action";

import type { AiSignalKind } from "@prisma/client";
import type { SignalItem } from "../server/list-signals";

import { cn } from "@/shared/lib/utils";

const KIND_ICONS: Record<AiSignalKind, typeof Bug> = {
  injury: HeartCrack,
  pain: AlertTriangle,
  demotivation: Zap,
  diet_slip: Utensils,
  session_feedback: MessageSquareQuote,
  frustration: AlertTriangle,
  distress: ShieldAlert,
  bug: Bug,
};

const SEVERITY_STYLES = {
  info: { stripe: "bg-sky-400", badge: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200" },
  warning: { stripe: "bg-amber-400", badge: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200" },
  urgent: { stripe: "bg-red-500", badge: "bg-red-600 text-white" },
} as const;

interface SignalListProps {
  items: SignalItem[];
  /** Admins get a link to the member's admin page */
  viewer: "coach" | "admin";
}

/** Alerts of the AI coach, with the buttons to mark them seen, resolved or open again. */
export function SignalList({ items, viewer }: SignalListProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const dateFormat = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const setStatus = (signalId: string, status: "open" | "acknowledged" | "resolved") => {
    setBusyId(signalId);
    setFailed(false);
    setSignalStatusAction({ signalId, status })
      .catch(() => null)
      .then((result) => {
        if (result?.data) startTransition(() => router.refresh());
        else setFailed(true);
      })
      .finally(() => setBusyId(null));
  };

  if (items.length === 0) {
    return <p className="rounded-2xl border border-dashed border-base-300 p-6 text-center text-sm text-base-content/60">{t("coach_alerts.empty")}</p>;
  }

  return (
    <div className="space-y-3">
      {failed && (
        <p aria-live="polite" className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-200">
          {t("coach_alerts.action_failed")}
        </p>
      )}
      <ul className="grid grid-cols-1 gap-3">
        {items.map((item) => {
          const Icon = KIND_ICONS[item.kind];
          const styles = SEVERITY_STYLES[item.severity];
          const busy = busyId === item.id || pending;
          return (
            <li
              className={cn(
                "relative min-w-0 overflow-hidden rounded-2xl border border-base-300 bg-base-100 p-4 ps-5",
                item.status === "resolved" && "opacity-70",
              )}
              key={item.id}
            >
              <span aria-hidden className={cn("absolute inset-y-0 start-0 w-1.5", styles.stripe)} />
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-black">
                  <Icon aria-hidden className="h-4 w-4 text-amber-500" />
                  {t(`coach_alerts.kind_${item.kind}`)}
                </span>
                <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", styles.badge)}>{t(`coach_alerts.severity_${item.severity}`)}</span>
                {item.audience === "admin" && (
                  <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-bold text-purple-800 dark:bg-purple-900/40 dark:text-purple-200">
                    {t("coach_alerts.admin_only")}
                  </span>
                )}
                <time className="ms-auto text-xs text-base-content/60" dateTime={item.updatedAt}>
                  {dateFormat.format(new Date(item.updatedAt))}
                </time>
              </div>

              <p className="mt-2 min-w-0 break-words text-sm font-semibold">
                {viewer === "admin" ? (
                  <Link className="text-amber-700 hover:underline dark:text-amber-300" href={`/admin/users/${item.member.id}`}>
                    {item.member.name}
                  </Link>
                ) : (
                  item.member.name
                )}{" "}
                <span className="font-normal text-base-content/60">· {item.member.email}</span>
              </p>
              <p className="mt-1 break-words text-sm">{item.summary}</p>
              {item.excerpt && (
                <p className="mt-2 break-words rounded-xl bg-base-200/70 px-3 py-2 text-sm italic text-base-content/80">
                  <span className="not-italic font-semibold">{t("coach_alerts.their_words")}</span> « {item.excerpt} »
                </p>
              )}
              {(item.occurrences > 1 || (item.handledBy && item.status !== "open")) && (
                <p className="mt-2 text-xs text-base-content/60">
                  {[
                    item.occurrences > 1 ? t("coach_alerts.occurrences", { n: item.occurrences }) : null,
                    item.handledBy && item.status !== "open" ? t("coach_alerts.handled_by", { name: item.handledBy }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {item.status === "open" && (
                  <button className="btn btn-sm btn-outline min-h-10 gap-1.5" disabled={busy} onClick={() => setStatus(item.id, "acknowledged")} type="button">
                    <Eye aria-hidden className="h-4 w-4" />
                    {t("coach_alerts.acknowledge")}
                  </button>
                )}
                {item.status !== "resolved" && (
                  <button className="btn btn-sm btn-success min-h-10 gap-1.5" disabled={busy} onClick={() => setStatus(item.id, "resolved")} type="button">
                    <CheckCheck aria-hidden className="h-4 w-4" />
                    {t("coach_alerts.resolve")}
                  </button>
                )}
                {item.status !== "open" && (
                  <button className="btn btn-sm btn-ghost min-h-10 gap-1.5" disabled={busy} onClick={() => setStatus(item.id, "open")} type="button">
                    <RotateCcw aria-hidden className="h-4 w-4" />
                    {t("coach_alerts.reopen")}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
