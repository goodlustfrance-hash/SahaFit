import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

import type { Locale } from "locales/types";

import { getServerUrl } from "@/shared/lib/server-url";
import { prisma } from "@/shared/lib/prisma";
import { preferredLocale } from "@/shared/constants/locale-preference";

/**
 * "Recevoir les nouveautés par e-mail" (User.newsEmailOptIn, off by default) and its one-click unsubscribe link. The
 * link carries a token signed with a key derived from BETTER_AUTH_SECRET (no new secret to set in Vercel): it names the
 * member, works without signing in, never expires, and can do nothing but turn the e-mails off.
 */

const TOKEN_VERSION = "n1";

function signingKey(secret = process.env.BETTER_AUTH_SECRET): Buffer {
  if (!secret) throw new Error("No secret to sign the unsubscribe links (BETTER_AUTH_SECRET)");
  // Its own key: a token of this link can never pass for anything else signed with the auth secret
  return Buffer.from(hkdfSync("sha256", secret, "sahafit", "news-email-unsubscribe", 32));
}

const mac = (payload: string, secret?: string) => createHmac("sha256", signingKey(secret)).update(payload).digest();

export function signUnsubscribeToken(userId: string, secret?: string): string {
  const payload = `${TOKEN_VERSION}.${Buffer.from(userId, "utf8").toString("base64url")}`;
  return `${payload}.${mac(payload, secret).toString("base64url")}`;
}

/** The member's id, or null for a token that was not made here (or was altered). */
export function verifyUnsubscribeToken(token: string | null | undefined, secret?: string): string | null {
  if (!token || token.length > 400) return null;
  const [version, encodedId, signature, ...rest] = token.split(".");
  if (version !== TOKEN_VERSION || !encodedId || !signature || rest.length > 0) return null;
  const expected = mac(`${version}.${encodedId}`, secret);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const userId = Buffer.from(encodedId, "base64url").toString("utf8");
  return userId || null;
}

/** The address of the link in an e-mail (GET opens the confirmation page; POST is the mailbox's one-click unsubscribe) */
export function unsubscribeUrl(userId: string, base = getServerUrl()): string {
  return `${base}/api/announcements/unsubscribe?token=${encodeURIComponent(signUnsubscribeToken(userId))}`;
}

/** RFC 8058 headers: the mailbox shows its own "Unsubscribe" button, which POSTs to the link */
export function listUnsubscribeHeaders(url: string): Record<string, string> {
  return { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
}

export type UnsubscribeStatus = "ok" | "invalid";

/** The page that confirms it (built in app/[locale]/(app)/unsubscribed): open to everyone, no account needed. */
export function unsubscribeConfirmationPath(locale: string | null | undefined, status: UnsubscribeStatus): string {
  return `/${preferredLocale(locale)}/unsubscribed?status=${status}`;
}

/**
 * The unsubscribe link was opened: the member's opt-in is turned off. "ok" also when it was already off or the account
 * is gone (the link says nothing about the account); `locale` is the member's language for the confirmation page.
 */
export async function unsubscribeFromNews(token: string | null | undefined): Promise<{ status: UnsubscribeStatus; locale: Locale }> {
  const userId = verifyUnsubscribeToken(token);
  if (!userId) return { status: "invalid", locale: preferredLocale(null) };
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
  await prisma.user.updateMany({ where: { id: userId, newsEmailOptIn: true }, data: { newsEmailOptIn: false, newsEmailOptInAt: null } });
  if (user) console.info("[announcements] news e-mails turned off by the unsubscribe link");
  return { status: "ok", locale: preferredLocale(user?.locale) };
}

/** The profile's switch. Returns the new value. */
export async function setNewsEmailOptIn(userId: string, optIn: boolean, now = new Date()): Promise<boolean> {
  await prisma.user.update({ where: { id: userId }, data: { newsEmailOptIn: optIn, newsEmailOptInAt: optIn ? now : null } });
  return optIn;
}

export async function getNewsEmailOptIn(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { newsEmailOptIn: true } });
  return user?.newsEmailOptIn ?? false;
}
