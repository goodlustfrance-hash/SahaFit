"use client";

import Link from "next/link";
import { Ban, CircleCheck, CircleX, Dumbbell, Flag, MailPlus } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { notificationDetail, notificationTextParams } from "./bell-view";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { NotificationKind } from "@prisma/client";
import type { BellNotification } from "../model/bell";

import { cn } from "@/shared/lib/utils";
import { localizedPath } from "@/shared/lib/localized-path";

const KIND_LOOK: Record<NotificationKind, { icon: LucideIcon; tone: string }> = {
  program_invited: { icon: MailPlus, tone: "bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300" },
  program_added: { icon: Dumbbell, tone: "bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300" },
  program_accepted: { icon: CircleCheck, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300" },
  program_declined: { icon: CircleX, tone: "bg-slate-200 text-slate-600 dark:bg-slate-400/15 dark:text-slate-300" },
  program_reported: { icon: Flag, tone: "bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-300" },
  coach_blocked: { icon: Ban, tone: "bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-300" },
};

/** The red mark of what is new, read out as "Unread" */
export function UnreadDot({ className }: { className?: string }) {
  const t = useI18n();
  return (
    <span className={cn("h-2.5 w-2.5 flex-none rounded-full bg-red-500 ring-2 ring-red-500/20", className)}>
      <span className="sr-only">{t("notifications.unread")}</span>
    </span>
  );
}

/** Names and titles stand out, and keep their own direction (<bdi>): a Latin name keeps its place in an Arabic sentence. */
function emphasized<P extends string>(params: Record<P, string>): Record<P, ReactNode> {
  const result = {} as Record<P, ReactNode>;
  for (const key of Object.keys(params) as P[]) {
    result[key] = (
      <bdi className="font-bold" key={key}>
        {params[key]}
      </bdi>
    );
  }
  return result;
}

/** The sentence of a notification in the reader's language, from its kind and the names of the moment. */
function NotificationSentence({ notification }: { notification: BellNotification }) {
  const t = useI18n();
  switch (notification.kind) {
    case "program_invited":
      return t("notifications.kind_program_invited", emphasized(notificationTextParams(notification)));
    case "program_added":
      return t("notifications.kind_program_added", emphasized(notificationTextParams(notification)));
    case "program_accepted":
      return t("notifications.kind_program_accepted", emphasized(notificationTextParams(notification)));
    case "program_declined":
      return t("notifications.kind_program_declined", emphasized(notificationTextParams(notification)));
    case "program_reported":
      return t("notifications.kind_program_reported", emphasized(notificationTextParams(notification)));
    case "coach_blocked":
      return t("notifications.kind_coach_blocked", emphasized(notificationTextParams(notification)));
    default:
      return null;
  }
}

/**
 * One notification: its sentence, the member's reason for a report (admins), the date, and the link to where it is
 * handled.
 */
interface NotificationItemProps {
  notification: BellNotification;
  /** Unread when the panel opened (its mark stays while it is open) */
  unread: boolean;
  onNavigate: () => void;
}

export function NotificationItem({ notification, unread, onNavigate }: NotificationItemProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const { icon: Icon, tone } = KIND_LOOK[notification.kind];
  const detail = notificationDetail(notification);
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(
    new Date(notification.createdAt),
  );

  return (
    <li>
      <Link
        className={cn(
          "flex min-w-0 items-start gap-3 rounded-xl border p-3 transition-colors hover:border-amber-400",
          unread ? "border-amber-300 bg-amber-50/70 dark:border-amber-500/40 dark:bg-amber-400/[0.06]" : "border-base-300",
        )}
        href={localizedPath(locale, notification.href)}
        onClick={onNavigate}
      >
        <span aria-hidden className={cn("flex h-9 w-9 flex-none items-center justify-center rounded-full", tone)}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm leading-snug text-base-content">
            <NotificationSentence notification={notification} />
          </span>
          {/* Whole: the bell may be the only copy of a report's reason (its e-mail can fail), and the coach's page does not show it */}
          {detail && (
            <span className="mt-1 block whitespace-pre-line break-words rounded-lg bg-base-200/70 px-2 py-1 text-xs text-base-content/80">
              {t("notifications.reason", { reason: <bdi>{detail}</bdi> })}
            </span>
          )}
          <span className="mt-0.5 block text-xs text-base-content/60">{date}</span>
        </span>
        {unread && <UnreadDot className="mt-1" />}
      </Link>
    </li>
  );
}
