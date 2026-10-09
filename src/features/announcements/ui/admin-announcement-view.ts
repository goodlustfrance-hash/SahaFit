import { ANNOUNCEMENT_KIND_LABELS } from "../model/announcement";

import type { AnnouncementKind, AnnouncementStatus } from "@prisma/client";
import type { DeliveryProgress, EmailBlock } from "../server/deliver-announcement.server";
import type { AdminAnnouncement } from "../server/announcements.server";
import type { AnnouncementAudience } from "../actions/announcement-audience.server";
import type { AnnouncementLocale } from "./announcement-draft";

/**
 * What Admin → Annonces says about an announcement (in French, like the rest of the admin): status, sendings, the
 * confirmation before publishing, and the follow-up of a sending that takes several calls.
 */

export const STATUS_LABELS: Record<AnnouncementStatus, string> = { draft: "Brouillon", published: "Publiée", unpublished: "Retirée" };
export const KIND_LABELS: Record<AnnouncementKind, string> = ANNOUNCEMENT_KIND_LABELS.fr;
export const LOCALE_NAMES: Record<AnnouncementLocale, string> = {
  fr: "Français",
  en: "Anglais",
  es: "Espagnol",
  pt: "Portugais",
  ru: "Russe",
  "zh-CN": "Chinois",
  ar: "Arabe",
};

const numberFormat = new Intl.NumberFormat("fr-FR");
/** "1 membre", "0 membre", "1 200 membres" (French keeps the singular for 0 and 1) */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${numberFormat.format(count)} ${count > 1 ? pluralForm : singular}`;
}

const dateTimeFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" });
const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" });
export const formatParisDateTime = (iso: string) => dateTimeFormat.format(new Date(iso));
export const formatParisDate = (iso: string) => dateFormat.format(new Date(iso));

const STATUS_ORDER: Record<AnnouncementStatus, number> = { draft: 0, published: 1, unpublished: 2 };
const sortDate = (announcement: AdminAnnouncement) =>
  announcement.status === "published" ? (announcement.publishedAt ?? announcement.updatedAt) : announcement.updatedAt;

/** Drafts first (the work in progress), then what members see, then what was taken down; the latest first in each. */
export function sortAnnouncementsForAdmin(list: AdminAnnouncement[]): AdminAnnouncement[] {
  return [...list].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || sortDate(b).localeCompare(sortDate(a)));
}

/** The latest of two copies of the same announcement (the page's, refreshed by the server, or an action's result) */
export function newerAnnouncement(
  a: AdminAnnouncement | null | undefined,
  b: AdminAnnouncement | null | undefined,
): AdminAnnouncement | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return b.updatedAt > a.updatedAt ? b : a;
}

// --- Sendings ---------------------------------------------------------------------------------------------------------

export type ChannelState =
  | { state: "off" }
  | { state: "sending"; sent: number; failed: number }
  /** Unpublished in the middle: it goes on if it is published again */
  | { state: "paused"; sent: number; failed: number }
  | { state: "blocked"; reason: Exclude<EmailBlock, null>; sent: number; failed: number }
  | { state: "sent"; sent: number; failed: number; at: string | null };

/**
 * Where each sending stands, from the announcement and, when the page has one, the latest progress of a call (more
 * recent than the announcement while a sending runs: counts only go up, so the higher one wins).
 */
export function channelStates(
  announcement: AdminAnnouncement,
  progress?: DeliveryProgress | null,
): { push: ChannelState; email: ChannelState } {
  const live = progress && progress.id === announcement.id ? progress : null;
  const paused = (live?.status ?? announcement.status) !== "published";

  const pushSent = Math.max(announcement.push.sent, live?.push.sent ?? 0);
  let push: ChannelState;
  if (!announcement.push.requestedAt && !live?.push.requested) push = { state: "off" };
  else if (announcement.push.sentAt || live?.push.done) push = { state: "sent", sent: pushSent, failed: 0, at: announcement.push.sentAt };
  else push = { state: paused ? "paused" : "sending", sent: pushSent, failed: 0 };

  const emailSent = Math.max(announcement.email.sent, live?.email.sent ?? 0);
  const emailFailed = Math.max(announcement.email.failed, live?.email.failed ?? 0);
  let email: ChannelState;
  if (!announcement.email.requestedAt && !live?.email.requested) email = { state: "off" };
  else if (announcement.email.sentAt || live?.email.done) email = { state: "sent", sent: emailSent, failed: emailFailed, at: announcement.email.sentAt };
  else if (paused) email = { state: "paused", sent: emailSent, failed: emailFailed };
  else if (live?.email.blocked) email = { state: "blocked", reason: live.email.blocked, sent: emailSent, failed: emailFailed };
  else email = { state: "sending", sent: emailSent, failed: emailFailed };

  return { push, email };
}

const reached = (count: number) => (count > 1 ? `${plural(count, "appareil")} atteints` : `${plural(count, "appareil")} atteint`);
const mailed = (sent: number, failed: number) => `${plural(sent, "envoyé")}${failed > 0 ? `, ${numberFormat.format(failed)} en échec` : ""}`;
const on = (at: string | null) => (at ? ` le ${formatParisDateTime(at)}` : "");

export function pushSummary(state: ChannelState): string {
  switch (state.state) {
    case "off":
      return "Pas de notification";
    case "sending":
      return `Notification en cours : ${reached(state.sent)}`;
    case "paused":
      return `Notification en pause (annonce retirée) : ${reached(state.sent)}`;
    case "blocked":
      return `Notification bloquée : ${reached(state.sent)}`;
    case "sent":
      return `Notification envoyée${on(state.at)} : ${reached(state.sent)}`;
  }
}

export function emailSummary(state: ChannelState): string {
  switch (state.state) {
    case "off":
      return "Pas d'e-mail";
    case "sending":
      return `E-mail en cours : ${mailed(state.sent, state.failed)}`;
    case "paused":
      return `E-mail en pause (annonce retirée) : ${mailed(state.sent, state.failed)}`;
    case "blocked":
      return state.reason === "smtp_not_configured"
        ? "E-mail en attente : aucun serveur d'e-mail n'est configuré (SMTP)"
        : `E-mail en pause : le serveur d'e-mail ne répond pas (${mailed(state.sent, state.failed)})`;
    case "sent":
      return `E-mail envoyé${on(state.at)} : ${mailed(state.sent, state.failed)}`;
  }
}

/** A sending was asked and has not finished (whatever the status): the page reads where it stands */
export const hasUnfinishedDelivery = (announcement: AdminAnnouncement) =>
  Boolean((announcement.push.requestedAt && !announcement.push.sentAt) || (announcement.email.requestedAt && !announcement.email.sentAt));

/** A sending asked for that has not finished, on a published announcement: the page offers to go on with it */
export function canResumeDelivery(announcement: AdminAnnouncement, progress?: DeliveryProgress | null): boolean {
  if (announcement.status !== "published") return false;
  const { push, email } = channelStates(announcement, progress);
  return [push, email].some((channel) => channel.state === "sending" || channel.state === "blocked");
}

/** One more call is worth it: published, something left, and the e-mail server not in the way */
export function shouldContinueDelivery(progress: DeliveryProgress | null): progress is DeliveryProgress {
  return Boolean(progress && progress.status === "published" && !progress.done && progress.email.blocked === null);
}

const sameProgress = (a: DeliveryProgress, b: DeliveryProgress) =>
  a.push.sent === b.push.sent && a.push.done === b.push.done && a.email.sent === b.email.sent && a.email.failed === b.email.failed;

/**
 * Keeps a sending going from the page: each call sends for about 40 s (the limit of a Vercel function), so the page
 * calls again while there is something left. It stops when it is done, blocked, unpublished, after `maxRounds` calls, or
 * when nothing moved `maxStalls` times in a row (another tab sending the same batches, a service down): the admin
 * can go on later with "Reprendre l'envoi", nothing is ever sent twice.
 */
export async function followDelivery({
  first,
  next,
  onProgress,
  cancelled = () => false,
  maxRounds = 40,
  maxStalls = 4,
}: {
  first: DeliveryProgress | null;
  next: () => Promise<DeliveryProgress | null>;
  onProgress: (progress: DeliveryProgress) => void;
  cancelled?: () => boolean;
  maxRounds?: number;
  maxStalls?: number;
}): Promise<DeliveryProgress | null> {
  let progress = first;
  let stalls = 0;
  for (let round = 0; round < maxRounds && shouldContinueDelivery(progress) && !cancelled(); round++) {
    const following = await next();
    if (!following) return null;
    stalls = sameProgress(progress, following) ? stalls + 1 : 0;
    progress = following;
    onProgress(following);
    if (stalls >= maxStalls) break;
  }
  return progress;
}

export interface Notice {
  tone: "ok" | "error";
  text: string;
}

/** What the admin is told once the page stops following a sending (`justPublished`: it went live with this click) */
export function deliveryOutcome(progress: DeliveryProgress | null, { justPublished = false }: { justPublished?: boolean } = {}): Notice {
  if (!progress) return { tone: "error", text: "Annonce introuvable : elle a peut-être été supprimée." };
  const parts = [
    progress.push.requested ? `notification : ${reached(progress.push.sent)}` : null,
    progress.email.requested ? `e-mail : ${mailed(progress.email.sent, progress.email.failed)}` : null,
  ].filter(Boolean);
  const published = justPublished ? "Annonce publiée. " : "";
  if (progress.done) {
    return {
      tone: "ok",
      text: parts.length > 0 ? `${published}Envoi terminé (${parts.join(" ; ")}).` : "Annonce publiée, sans notification ni e-mail.",
    };
  }
  if (progress.status !== "published") {
    return { tone: "error", text: "Envoi en pause : l'annonce n'est plus publiée. Il reprendra si tu la publies à nouveau." };
  }
  if (progress.email.blocked === "smtp_not_configured") {
    const then = "Clique sur « Reprendre l'envoi » une fois qu'il l'est.";
    return { tone: "error", text: `${published}L'e-mail attend : aucun serveur d'e-mail n'est configuré (SMTP). ${then}` };
  }
  if (progress.email.blocked === "smtp_failing") {
    return {
      tone: "error",
      text: "Le serveur d'e-mail ne répond pas : l'envoi est en pause, rien n'est perdu. Réessaie plus tard avec « Reprendre l'envoi ».",
    };
  }
  return { tone: "error", text: "L'envoi n'est pas terminé. Clique sur « Reprendre l'envoi » pour continuer." };
}

// --- Before publishing ------------------------------------------------------------------------------------------------

/** The hint under "Envoyer une notification sur le téléphone" */
export function pushAudienceText(audience: AnnouncementAudience): string {
  const devices = [
    audience.pushDevices.web > 0 ? plural(audience.pushDevices.web, "navigateur") : null,
    audience.pushDevices.app > 0 ? plural(audience.pushDevices.app, "téléphone Android", "téléphones Android") : null,
  ].filter(Boolean);
  const who = `${plural(audience.pushMembers, "membre")} avec un appareil qui accepte les notifications${devices.length > 0 ? ` (${devices.join(", ")})` : ""}.`;
  // The iOS 1.0 store app has no push; an iPhone that put the site on its home screen has web push (a browser here)
  const iphone =
    "Rien dans l'app iPhone de l'App Store pour l'instant (un iPhone qui a mis SahaFit sur l'écran d'accueil compte parmi les navigateurs).";
  return `${who} ${iphone}`;
}

/** Missing configuration that would stop the push, or null */
export function pushConfigWarning(audience: AnnouncementAudience): string | null {
  const { webPush, appPush } = audience.configured;
  if (!webPush && !appPush) return "Les notifications ne sont pas configurées (clés VAPID et Firebase) : rien ne partira.";
  if (!webPush) return "Les notifications des navigateurs ne sont pas configurées (clés VAPID) : seuls les téléphones Android les recevront.";
  if (!appPush) return "Les notifications de l'app Android ne sont pas configurées (Firebase) : seuls les navigateurs les recevront.";
  return null;
}

/** The hint under "Envoyer un e-mail aux membres abonnés aux nouveautés" */
export function emailAudienceText(audience: AnnouncementAudience): string {
  const inscribed = `${plural(audience.emailMembers, "membre abonné", "membres abonnés")} aux nouveautés par e-mail (adresse confirmée).`;
  if (audience.emailUnverified === 0) return inscribed;
  const unverified =
    audience.emailUnverified > 1
      ? `${numberFormat.format(audience.emailUnverified)} autres, sans adresse confirmée, ne le recevront pas.`
      : "1 autre, sans adresse confirmée, ne le recevra pas.";
  return `${inscribed} ${unverified}`;
}

export function emailConfigWarning(audience: AnnouncementAudience): string | null {
  return audience.configured.email ? null : "Aucun serveur d'e-mail n'est configuré (SMTP) : l'e-mail attendra qu'il le soit.";
}

/**
 * The lines of the confirmation before publishing (or before sending more for a published one): who sees it, what is
 * sent to how many (and what cannot leave for lack of configuration), the languages that will show French.
 */
export function publishConfirmationLines({
  status,
  audience,
  push,
  email,
  missingLocales,
}: {
  status: AnnouncementStatus | null;
  audience: AnnouncementAudience;
  /** The sending is asked now (not one asked before) */
  push: boolean;
  email: boolean;
  missingLocales: AnnouncementLocale[];
}): string[] {
  const lines: string[] = [];
  if (status !== "published") {
    lines.push(`Elle apparaît tout de suite dans la cloche de tous les membres (${plural(audience.members, "compte")}).`);
  }
  lines.push(
    push
      ? `Notification sur le téléphone : ${plural(audience.pushMembers, "membre")} (${plural(audience.pushDevices.web + audience.pushDevices.app, "appareil")}).`
      : "Pas de notification.",
  );
  const pushWarning = push ? pushConfigWarning(audience) : null;
  if (pushWarning) lines.push(pushWarning);
  lines.push(
    email
      ? `E-mail : ${plural(audience.emailMembers, "membre abonné", "membres abonnés")} aux nouveautés (adresse confirmée).`
      : "Pas d'e-mail.",
  );
  const emailWarning = email ? emailConfigWarning(audience) : null;
  if (emailWarning) lines.push(emailWarning);
  if (missingLocales.length > 0) {
    lines.push(
      `Pas de traduction en ${missingLocales.map((locale) => LOCALE_NAMES[locale].toLowerCase()).join(", ")} : ces membres verront le texte en français.`,
    );
  }
  if (push || email) lines.push("Un envoi part une seule fois : il ne peut être ni annulé ni refait.");
  return lines;
}
