import { randomUUID } from "crypto";

import { handoffChallenge, isHandoffToken, randomHandoffToken } from "../lib/app-google-handoff";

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
