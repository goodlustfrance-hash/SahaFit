"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, ExternalLink, MapPin, Newspaper, Sparkles } from "lucide-react";
import { rtlLocales } from "locales/types";
import { useCurrentLocale, useI18n } from "locales/client";

import { UnreadDot } from "./notification-item";
import { announcementLink, formatEventDate, isLongAnnouncementBody } from "./bell-view";

import type { LucideIcon } from "lucide-react";
import type { AnnouncementKind } from "@prisma/client";
import type { BellAnnouncement } from "../model/bell";

import { cn } from "@/shared/lib/utils";
import { localizedPath } from "@/shared/lib/localized-path";
import { announcementKindLabel } from "@/features/announcements/model/announcement";

const KIND_LOOK: Record<AnnouncementKind, { icon: LucideIcon; badge: string }> = {
  feature: { icon: Sparkles, badge: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300" },
  news: { icon: Newspaper, badge: "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300" },
  event: { icon: CalendarDays, badge: "bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300" },
};

const CTA = "mt-3 inline-flex min-h-10 items-center gap-1 rounded-xl bg-amber-400 px-3 text-sm font-bold text-amber-950 transition-colors hover:bg-amber-300";

/**
 * One announcement of the SahaFit team: its kind, title, image, text (folded when long), the date and place of an
 * event, and its link (a page of the site, or an address opened apart). The texts take the direction of their own
 * language: French shown to an Arabic reader stays left to right.
 */
interface AnnouncementCardProps {
  announcement: BellAnnouncement;
  /** Unread when the panel opened (its mark stays while it is open) */
  unread: boolean;
  onNavigate: () => void;
}

export function AnnouncementCard({ announcement, unread, onNavigate }: AnnouncementCardProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [expanded, setExpanded] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const { icon: KindIcon, badge } = KIND_LOOK[announcement.kind];
  const long = isLongAnnouncementBody(announcement.body);
  const link = announcementLink(announcement.linkUrl);
  const isEvent = announcement.kind === "event" && (announcement.eventAt || announcement.eventPlace);
  const titleId = `announcement-${announcement.id}`;
  const published = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(new Date(announcement.publishedAt));

  return (
    <li>
      <article
        aria-labelledby={titleId}
        className={cn(
          "rounded-2xl border p-3",
          unread ? "border-amber-300 bg-amber-50/70 dark:border-amber-500/40 dark:bg-amber-400/[0.06]" : "border-base-300",
        )}
      >
        <div className="flex items-center gap-2">
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold", badge)}>
            <KindIcon aria-hidden className="h-3 w-3" />
            {announcementKindLabel(locale, announcement.kind)}
          </span>
          <span className="text-xs text-base-content/60">{published}</span>
          {unread && <UnreadDot className="ms-auto" />}
        </div>

        <div dir={rtlLocales.includes(announcement.lang) ? "rtl" : "ltr"} lang={announcement.lang}>
          <h4 className="mt-2 break-words text-base font-bold leading-snug text-base-content" id={titleId}>
            {announcement.title}
          </h4>
          {announcement.imageUrl && !imageFailed && (
            // An https address of any host, chosen by the team: next/image would need each host declared
            <img
              alt=""
              className="mt-2 aspect-[16/9] w-full rounded-xl bg-base-200 object-cover"
              loading="lazy"
              onError={() => setImageFailed(true)}
              referrerPolicy="no-referrer"
              src={announcement.imageUrl}
            />
          )}
          {announcement.body && (
            <p className={cn("mt-2 whitespace-pre-line break-words text-sm text-base-content/85", long && !expanded && "line-clamp-4")}>
              {announcement.body}
            </p>
          )}
        </div>
        {long && (
          <button
            aria-expanded={expanded}
            className="mt-1 block min-h-8 text-xs font-bold text-amber-700 hover:underline dark:text-amber-300"
            onClick={() => setExpanded((value) => !value)}
            type="button"
          >
            {expanded ? t("notifications.read_less") : t("notifications.read_more")}
          </button>
        )}

        {isEvent && (
          <dl className="mt-2 space-y-1.5 rounded-xl bg-violet-50 p-2.5 text-sm dark:bg-violet-400/10">
            {announcement.eventAt && (
              <div className="flex items-start gap-2">
                <dt className="flex-none">
                  <CalendarDays aria-hidden className="mt-0.5 h-4 w-4 text-violet-600 dark:text-violet-300" />
                  <span className="sr-only">{t("notifications.event_date")}</span>
                </dt>
                <dd className="font-semibold text-base-content first-letter:uppercase">{formatEventDate(announcement.eventAt, locale)}</dd>
              </div>
            )}
            {announcement.eventPlace && (
              <div className="flex items-start gap-2">
                <dt className="flex-none">
                  <MapPin aria-hidden className="mt-0.5 h-4 w-4 text-violet-600 dark:text-violet-300" />
                  <span className="sr-only">{t("notifications.event_place")}</span>
                </dt>
                <dd className="min-w-0 break-words text-base-content" dir="auto">
                  {announcement.eventPlace}
                </dd>
              </div>
            )}
          </dl>
        )}

        {link &&
          (link.external ? (
            <a className={CTA} href={link.href} rel="noopener noreferrer" target="_blank">
              {t("notifications.learn_more")}
              <ExternalLink aria-hidden className="h-4 w-4" />
              <span className="sr-only">{t("notifications.new_window")}</span>
            </a>
          ) : (
            // A page written without a language ("/pilates") opens in the reader's
            <Link className={CTA} href={localizedPath(locale, link.href)} onClick={onNavigate}>
              {t("notifications.learn_more")}
              <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
            </Link>
          ))}
      </article>
    </li>
  );
}
