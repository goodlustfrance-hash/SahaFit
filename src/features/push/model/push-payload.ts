import { z } from "zod";

/**
 * What a notification carries from the server to the service worker (public/sw.js reads the same fields). The url is
 * a path of this site: the worker opens nothing else.
 */
export interface PushPayload {
  title: string;
  body: string;
  /** Path opened when the notification is tapped, e.g. "/fr/coach/alerts" */
  url: string;
  /** Same tag = the new notification replaces the previous one instead of stacking */
  tag?: string;
}

export const PUSH_TITLE_MAX = 80;
export const PUSH_BODY_MAX = 180;

const shorten = (text: string, max: number) => {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
};

/** Short texts (phones cut them anyway) and a same-site path only. */
export function buildPushPayload({ title, body, url, tag }: PushPayload): PushPayload {
  const safeUrl = url.startsWith("/") && !url.startsWith("//") ? url : "/";
  return { title: shorten(title, PUSH_TITLE_MAX), body: shorten(body, PUSH_BODY_MAX), url: safeUrl, ...(tag ? { tag } : {}) };
}

/** A subscription as the browser gives it (PushSubscription.toJSON()). */
export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2000).startsWith("https://"),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

/** The push service says the subscription is gone (unsubscribed, expired, app removed): it is deleted. */
export function isGoneStatus(status: number | undefined): boolean {
  return status === 404 || status === 410;
}

/** The VAPID public key (base64url) as the browser's subscribe() wants it. */
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = (value + "=".repeat((4 - (value.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index++) bytes[index] = raw.charCodeAt(index);
  return bytes;
}
