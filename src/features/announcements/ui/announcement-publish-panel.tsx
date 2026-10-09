"use client";

import { useEffect, useRef } from "react";
import { BellRing, EyeOff, LoaderCircle, Mail, RotateCw, Send, Smartphone } from "lucide-react";

import {
  canResumeDelivery,
  channelStates,
  emailAudienceText,
  emailConfigWarning,
  emailSummary,
  formatParisDateTime,
  publishConfirmationLines,
  pushAudienceText,
  pushConfigWarning,
  pushSummary,
} from "./admin-announcement-view";

import type { ReactNode } from "react";
import type { DeliveryProgress } from "../server/deliver-announcement.server";
import type { AdminAnnouncement } from "../server/announcements.server";
import type { AnnouncementAudience } from "../actions/announcement-audience.server";
import type { AnnouncementLocale } from "./announcement-draft";
import type { ChannelState } from "./admin-announcement-view";

import { cn } from "@/shared/lib/utils";

interface PublishPanelProps {
  /** The saved announcement, null while the form was never saved */
  announcement: AdminAnnouncement | null;
  audience: AnnouncementAudience;
  progress: DeliveryProgress | null;
  sendPush: boolean;
  sendEmail: boolean;
  onSendPushChange: (value: boolean) => void;
  onSendEmailChange: (value: boolean) => void;
  /** The confirmation is open with these numbers (read again when it opened) */
  confirmation: { audience: AnnouncementAudience } | null;
  missingLocales: AnnouncementLocale[];
  title: string;
  running: string | null;
  onAskPublish: () => void;
  onConfirmPublish: () => void;
  onCancelPublish: () => void;
  onResume: () => void;
  onUnpublish: () => void;
}

/**
 * The bottom of the form: the two sendings (each sent once, so a sending already asked shows where it stands instead of a
 * checkbox), the publish button and its confirmation, going on with an unfinished sending, unpublishing.
 */
export function AnnouncementPublishPanel({
  announcement,
  audience,
  progress,
  sendPush,
  sendEmail,
  onSendPushChange,
  onSendEmailChange,
  confirmation,
  missingLocales,
  title,
  running,
  onAskPublish,
  onConfirmPublish,
  onCancelPublish,
  onResume,
  onUnpublish,
}: PublishPanelProps) {
  const status = announcement?.status ?? null;
  const channels = announcement ? channelStates(announcement, progress) : { push: { state: "off" } as const, email: { state: "off" } as const };
  const pushAsked = channels.push.state !== "off";
  const emailAsked = channels.email.state !== "off";
  const busy = running !== null;
  const waiting = busy ? "cursor-wait opacity-50" : "";
  const published = status === "published";
  // A published announcement can still get the sending it did not ask for; with both asked there is nothing to send
  const canSendMore = !published || !pushAsked || !emailAsked;
  const asksSomething = (sendPush && !pushAsked) || (sendEmail && !emailAsked);
  const publishLabel = status === "unpublished" ? "Publier à nouveau" : published ? "Envoyer" : "Publier";
  const sending = running === "publish" || running === "resume";

  // The button clicked goes away with the confirmation's opening: focus moves to it (keyboard, screen readers), and back
  // to the button once it closes
  const confirmRef = useRef<HTMLButtonElement>(null);
  const publishRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  const confirming = confirmation !== null;
  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
    else if (wasConfirming.current) publishRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  return (
    <section aria-labelledby="announcement-publish-title" className="space-y-3 rounded-2xl border border-base-300 p-3 sm:p-4">
      <div>
        <h3 className="flex items-center gap-2 font-black" id="announcement-publish-title">
          <BellRing aria-hidden className="h-4 w-4 text-amber-500" />
          Publication
        </h3>
        <p className="text-sm text-base-content/70">
          {status === "published" && announcement?.publishedAt
            ? `Publiée le ${formatParisDateTime(announcement.publishedAt)} : tous les membres la voient dans la cloche.`
            : status === "unpublished"
              ? "Retirée de la cloche. La publier à nouveau la remet à sa place, sans renvoyer ce qui est déjà parti."
              : "Pas encore visible. Une fois publiée, tous les membres la voient dans la cloche, dans leur langue."}
        </p>
      </div>

      <Channel
        asked={pushAsked}
        audienceText={pushAudienceText(audience)}
        checked={sendPush}
        disabled={busy}
        icon={<Smartphone aria-hidden className="h-4 w-4" />}
        label="Envoyer une notification sur le téléphone"
        onChange={onSendPushChange}
        state={channels.push}
        summary={pushSummary(channels.push)}
        warning={pushConfigWarning(audience)}
      />
      <Channel
        asked={emailAsked}
        audienceText={emailAudienceText(audience)}
        checked={sendEmail}
        disabled={busy}
        icon={<Mail aria-hidden className="h-4 w-4" />}
        label="Envoyer un e-mail aux membres abonnés aux nouveautés"
        onChange={onSendEmailChange}
        state={channels.email}
        summary={emailSummary(channels.email)}
        warning={emailConfigWarning(audience)}
      />

      {sending && (
        <p className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100" role="status">
          <LoaderCircle aria-hidden className="h-4 w-4 flex-none animate-spin" />
          Envoi en cours, par lots. Garde cette page ouverte jusqu&apos;à la fin ; si elle se ferme, « Reprendre l&apos;envoi » repart où il
          s&apos;est arrêté.
        </p>
      )}

      {confirmation ? (
        <div aria-labelledby="announcement-confirm-title" className="space-y-3 rounded-2xl border border-amber-400 bg-amber-50/60 p-3 dark:bg-amber-500/10" role="alertdialog">
          <p className="font-bold" id="announcement-confirm-title">
            {published ? `Envoyer « ${title} » ?` : `Publier « ${title} » ?`}
          </p>
          <ul className="list-disc space-y-1 ps-5 text-sm">
            {publishConfirmationLines({
              status,
              audience: confirmation.audience,
              push: sendPush && !pushAsked,
              email: sendEmail && !emailAsked,
              missingLocales,
            }).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button
              aria-disabled={busy}
              className={cn("btn btn-primary btn-sm", waiting)}
              onClick={onConfirmPublish}
              ref={confirmRef}
              type="button"
            >
              {running === "publish" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <Send aria-hidden className="h-4 w-4" />}
              {published ? "Oui, envoyer" : "Oui, publier"}
            </button>
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={onCancelPublish} type="button">
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {canSendMore && (
            <button
              aria-disabled={busy}
              className={cn("btn btn-primary btn-sm", waiting)}
              disabled={published && !asksSomething}
              onClick={onAskPublish}
              ref={publishRef}
              type="button"
            >
              {running === "audience" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <Send aria-hidden className="h-4 w-4" />}
              {publishLabel}
            </button>
          )}
          {announcement && canResumeDelivery(announcement, progress) && (
            <button aria-disabled={busy} className={cn("btn btn-outline btn-sm", waiting)} onClick={onResume} type="button">
              {running === "resume" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <RotateCw aria-hidden className="h-4 w-4" />}
              Reprendre l&apos;envoi
            </button>
          )}
          {published && (
            <button aria-disabled={busy} className={cn("btn btn-ghost btn-sm", waiting)} onClick={onUnpublish} type="button">
              {running === "unpublish" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <EyeOff aria-hidden className="h-4 w-4" />}
              Retirer de la cloche
            </button>
          )}
        </div>
      )}
      {published && !canSendMore && !confirmation && (
        <p className="text-xs text-base-content/60">La notification et l&apos;e-mail ont déjà été demandés : ils ne partent qu&apos;une fois.</p>
      )}
    </section>
  );
}

function Channel({
  label,
  icon,
  asked,
  checked,
  disabled,
  onChange,
  state,
  summary,
  audienceText,
  warning,
}: {
  label: string;
  icon: ReactNode;
  asked: boolean;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
  state: ChannelState;
  summary: string;
  audienceText: string;
  warning: string | null;
}) {
  if (asked) {
    // Asked once, sent once: what happened instead of a checkbox that could suggest sending it again
    const tone =
      state.state === "sent"
        ? "text-emerald-700 dark:text-emerald-400"
        : state.state === "blocked"
          ? "text-red-700 dark:text-red-400"
          : "text-amber-700 dark:text-amber-400";
    return (
      <div className="flex items-start gap-2 text-sm">
        <span className="mt-0.5 flex-none text-base-content/60">{icon}</span>
        <span className="min-w-0">
          <span className="block font-semibold">{label}</span>
          <span className={cn("block text-xs font-semibold", tone)}>{summary}</span>
        </span>
      </div>
    );
  }
  return (
    <label className="flex cursor-pointer items-start gap-2 text-sm">
      <input
        checked={checked}
        className="checkbox checkbox-sm mt-0.5"
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 font-semibold">
          {icon}
          {label}
        </span>
        <span className="block text-xs text-base-content/70">{audienceText}</span>
        {warning && <span className="block text-xs font-semibold text-amber-700 dark:text-amber-400">{warning}</span>}
      </span>
    </label>
  );
}
