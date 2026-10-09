"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarClock, LoaderCircle, Mail, Pencil, RotateCw, Smartphone } from "lucide-react";

import { missingTranslations, TRANSLATED_LOCALES } from "../model/announcement";
import {
  canResumeDelivery,
  channelStates,
  emailSummary,
  formatParisDate,
  formatParisDateTime,
  KIND_LABELS,
  pushSummary,
  STATUS_LABELS,
} from "./admin-announcement-view";

import type { AnnouncementStatus } from "@prisma/client";
import type { DeliveryProgress } from "../server/deliver-announcement.server";
import type { AdminAnnouncement } from "../server/announcements.server";
import type { ChannelState } from "./admin-announcement-view";

import { cn } from "@/shared/lib/utils";

const STATUS_STYLES: Record<AnnouncementStatus, string> = {
  draft: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
  published: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  unpublished: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200",
};

const CHANNEL_TONE: Record<ChannelState["state"], string> = {
  off: "text-base-content/50",
  sending: "text-amber-700 dark:text-amber-400",
  paused: "text-amber-700 dark:text-amber-400",
  blocked: "text-red-700 dark:text-red-400",
  sent: "text-emerald-700 dark:text-emerald-400",
};

function Badge({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold leading-5", className)}>{children}</span>;
}

/** The image of the announcement, small; nothing when it does not load (the form says why) */
function Thumbnail({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // Rendered on the server, the image may fail before React listens to it: checked once mounted too
  useEffect(() => {
    const image = ref.current;
    if (image?.complete && image.naturalWidth === 0) setFailed(true);
  }, [url]);
  if (failed) return null;
  return (
    // A plain img: the address can be any https host, which next/image would have to list
    <img
      alt=""
      className="hidden h-16 w-16 flex-none rounded-xl bg-base-200 object-cover sm:block"
      onError={() => setFailed(true)}
      ref={ref}
      referrerPolicy="no-referrer"
      src={url}
    />
  );
}

function datesLine(announcement: AdminAnnouncement): string {
  const by = announcement.author ? ` par ${announcement.author}` : "";
  if (announcement.status === "published" && announcement.publishedAt) return `Publiée le ${formatParisDateTime(announcement.publishedAt)}${by}`;
  if (announcement.status === "unpublished") {
    const first = announcement.publishedAt ? `publiée le ${formatParisDate(announcement.publishedAt)}, ` : "";
    return `Retirée (${first}modifiée le ${formatParisDate(announcement.updatedAt)})${by}`;
  }
  return `Créée le ${formatParisDate(announcement.createdAt)}${by} · modifiée le ${formatParisDateTime(announcement.updatedAt)}`;
}

interface AnnouncementListProps {
  items: AdminAnnouncement[];
  progress: Record<string, DeliveryProgress>;
  openId: string | null;
  running: string | null;
  onOpen: (id: string) => void;
  onResume: (id: string) => void;
}

/** Every announcement with its status, its dates and where its sendings stand. */
export function AnnouncementList({ items, progress, openId, running, onOpen, onResume }: AnnouncementListProps) {
  const busy = running !== null;

  if (items.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-base-300 p-8 text-center text-base-content/60">
        Aucune annonce pour l&apos;instant. La première apparaîtra ici.
      </p>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-2">
      {items.map((announcement) => {
        const channels = channelStates(announcement, progress[announcement.id]);
        const missing = missingTranslations(announcement.content);
        const open = announcement.id === openId;
        const title = announcement.content.fr.title || "(sans titre)";
        return (
          <li
            className={cn(
              "rounded-2xl border p-3 sm:p-4",
              open ? "border-amber-400 bg-amber-50/50 dark:bg-amber-500/5" : "border-base-300 bg-base-100",
            )}
            key={announcement.id}
          >
            <div className="flex flex-wrap items-start gap-3">
              {announcement.imageUrl && <Thumbnail url={announcement.imageUrl} />}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge className={STATUS_STYLES[announcement.status]}>{STATUS_LABELS[announcement.status]}</Badge>
                  <Badge className="bg-base-200 text-base-content/80">{KIND_LABELS[announcement.kind]}</Badge>
                  <Badge
                    className={
                      missing.length === 0
                        ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300"
                        : "bg-base-200 text-base-content/70"
                    }
                  >
                    {TRANSLATED_LOCALES.length - missing.length}/{TRANSLATED_LOCALES.length} traductions
                  </Badge>
                </div>
                <p className="break-words font-bold">{title}</p>
                <p className="text-xs text-base-content/60">{datesLine(announcement)}</p>
                {announcement.kind === "event" && (announcement.eventAt || announcement.eventPlace) && (
                  <p className="flex items-center gap-1.5 text-xs text-base-content/70">
                    <CalendarClock aria-hidden className="h-3.5 w-3.5 flex-none" />
                    <span className="min-w-0 break-words">
                      {[announcement.eventAt ? formatParisDateTime(announcement.eventAt) : null, announcement.eventPlace]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </p>
                )}
                <p className={cn("flex items-center gap-1.5 text-xs font-semibold", CHANNEL_TONE[channels.push.state])}>
                  <Smartphone aria-hidden className="h-3.5 w-3.5 flex-none" />
                  {pushSummary(channels.push)}
                </p>
                <p className={cn("flex items-center gap-1.5 text-xs font-semibold", CHANNEL_TONE[channels.email.state])}>
                  <Mail aria-hidden className="h-3.5 w-3.5 flex-none" />
                  {emailSummary(channels.email)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {canResumeDelivery(announcement, progress[announcement.id]) && (
                  <button
                    aria-disabled={busy}
                    className={cn("btn btn-outline btn-xs", busy && "cursor-wait opacity-50")}
                    onClick={() => !busy && onResume(announcement.id)}
                    type="button"
                  >
                    {running === `resume-${announcement.id}` ? (
                      <LoaderCircle aria-hidden className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCw aria-hidden className="h-3.5 w-3.5" />
                    )}
                    Reprendre l&apos;envoi
                  </button>
                )}
                <button
                  aria-current={open ? "true" : undefined}
                  aria-disabled={busy}
                  aria-label={`Modifier « ${title} »`}
                  className={cn("btn btn-ghost btn-xs", busy && "cursor-wait opacity-50")}
                  onClick={() => !busy && onOpen(announcement.id)}
                  type="button"
                >
                  <Pencil aria-hidden className="h-4 w-4" />
                  <span className="sr-only sm:not-sr-only">Modifier</span>
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
