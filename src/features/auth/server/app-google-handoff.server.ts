import { randomUUID, timingSafeEqual } from "crypto";

import { APP_GOOGLE_COOKIE_PATH, handoffChallenge, isHandoffToken, randomHandoffToken } from "../lib/app-google-handoff";

import { prisma } from "@/shared/lib/prisma";

/** Time the app has to come back after the Chrome tab (the token is single-use anyway). */
const HANDOFF_TTL_MS = 5 * 60 * 1000;
const IDENTIFIER_PREFIX = "app-google-handoff:";

/**
 * The session cookies of better-auth (with or without the __Secure- prefix of HTTPS). Since better-auth 1.6 the session
 * cache is cut into numbered cookies (session_data.0, .1...) when it grows over about 4 KB: all of them go to the app.
 */
export const isSessionCookie = (name: string) => /(^|[.-])better-auth\.session_(token|data(\.\d{1,2})?)$/.test(name);

export interface HandoffCookie {
  name: string;
  value: string;
}

interface HandoffRecord {
  challenge: string;
  cookies: HandoffCookie[];
  sessionExpiresAt: string;
}

/** Keeps the Chrome tab's session cookies under a new one-time token (the "verification" table of better-auth). */
export async function createHandoff(input: {
  challenge: string;
  cookies: HandoffCookie[];
  sessionExpiresAt: Date;
}): Promise<string> {
  const token = randomHandoffToken();
  const now = new Date();
  const record: HandoffRecord = {
    challenge: input.challenge,
    cookies: input.cookies,
    sessionExpiresAt: input.sessionExpiresAt.toISOString(),
  };
  await prisma.verification.create({
    data: {
      id: randomUUID(),
      identifier: IDENTIFIER_PREFIX + token,
      value: JSON.stringify(record),
      expiresAt: new Date(now.getTime() + HANDOFF_TTL_MS),
      createdAt: now,
      updatedAt: now,
    },
  });
  return token;
}

/**
 * The cookies for the app, once: the token is deleted at the first use, and only the holder of the verifier whose
 * SHA-256 went through the sign-in gets them. Null for anything else (unknown, used, expired or wrong verifier).
 */
export async function consumeHandoff(
  token: string,
  verifier: string,
): Promise<{ cookies: HandoffCookie[]; sessionExpiresAt: Date } | null> {
  if (!isHandoffToken(token) || !isHandoffToken(verifier)) return null;
  const identifier = IDENTIFIER_PREFIX + token;
  const row = await prisma.verification.findFirst({ where: { identifier } });
  if (!row) return null;
  const { count } = await prisma.verification.deleteMany({ where: { id: row.id } });
  if (count === 0 || row.expiresAt.getTime() < Date.now()) return null;
  try {
    const record = JSON.parse(row.value) as HandoffRecord;
    if ((await handoffChallenge(verifier)) !== record.challenge) return null;
    return { cookies: record.cookies, sessionExpiresAt: new Date(record.sessionExpiresAt) };
  } catch {
    return null;
  }
}

/**
 * The cookie /api/app/google/start sets in the browser tab, and /api/app/google/done requires before handing a session
 * over: done mints a token only in the browser that started this very sign-in (same challenge), never in a browser that
 * is merely signed in to the site and opens a link to done with someone else's challenge. SameSite=Lax: it comes back
 * with the top-level GET redirects from Google's page to the callback and on to done, like better-auth's own state and
 * session cookies on the same way. Path=/api/app/google: sent to these routes only.
 */
const START_COOKIE = "sahafit.app_google_start";
/** Time to go through Google's page (better-auth's state cookie lasts 5 minutes anyway). */
export const START_COOKIE_MAX_AGE_S = 10 * 60;

/** With the __Secure- prefix over HTTPS, like better-auth's cookies. */
export const startCookieName = (secure: boolean) => (secure ? `__Secure-${START_COOKIE}` : START_COOKIE);

/** The cookie start sets: the challenge and when it was set (done also refuses it after START_COOKIE_MAX_AGE_S). */
export function startCookie(challenge: string, secure: boolean, now = Date.now()) {
  return {
    name: startCookieName(secure),
    value: `${challenge}.${now}`,
    options: { httpOnly: true, secure, sameSite: "lax" as const, path: APP_GOOGLE_COOKIE_PATH, maxAge: START_COOKIE_MAX_AGE_S },
  };
}

/** The same cookie, removed: done takes it once, whatever the outcome. */
export function clearedStartCookie(secure: boolean) {
  const { name, options } = startCookie("", secure);
  return { name, value: "", options: { ...options, maxAge: 0 } };
}

/** The tab's start cookie is the one of this challenge, set less than START_COOKIE_MAX_AGE_S ago. */
export function startedInThisBrowser(cookieValue: string | undefined, challenge: string, now = Date.now()): boolean {
  if (!cookieValue || !isHandoffToken(challenge)) return false;
  const dot = cookieValue.lastIndexOf(".");
  if (dot < 0) return false;
  const stored = cookieValue.slice(0, dot);
  const setAt = Number(cookieValue.slice(dot + 1));
  if (!isHandoffToken(stored) || !Number.isSafeInteger(setAt) || Math.abs(now - setAt) > START_COOKIE_MAX_AGE_S * 1000) return false;
  return timingSafeEqual(Buffer.from(stored), Buffer.from(challenge));
}

/**
 * How recent the tab's session must be when done hands it over. better-auth's callback after Google always makes a new
 * session and replaces the tab's session cookies with it, even when the tab was already signed in (a Chrome tab on
 * Android shares Chrome's cookies, so it is when the member is signed in to the site in Chrome), then redirects straight
 * to done: that session is seconds old. An older one was not made by this sign-in.
 */
export const FRESH_SESSION_MS = 2 * 60 * 1000;

export function isFreshSession(createdAt: Date | string | number | null | undefined, now = Date.now()): boolean {
  const created = createdAt == null ? Number.NaN : new Date(createdAt).getTime();
  return Number.isFinite(created) && now - created <= FRESH_SESSION_MS;
}

/**
 * A request sent by a page of the site itself (the app's page, with fetch): an Origin header that is exactly one of the
 * site's web origins (better-auth's trusted origins) and, when the browser says where the request comes from
 * (Sec-Fetch-Site), the same origin. A missing or "null" Origin is refused: the browsers that run the app's page always
 * send it with a POST, and an old browser that leaves it out of a form sent by another site must not get through.
 */
export function isOwnPagePost(headers: Headers, trustedOrigins: readonly string[]): boolean {
  const fetchSite = headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin") return false;
  const origin = headers.get("origin");
  if (!origin) return false;
  try {
    const url = new URL(origin);
    return (url.protocol === "https:" || url.protocol === "http:") && url.origin === origin && trustedOrigins.includes(origin);
  } catch {
    return false;
  }
}
