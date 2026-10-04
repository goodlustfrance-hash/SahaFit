import { createPrivateKey, sign } from "node:crypto";

import { prisma } from "@/shared/lib/prisma";
import { SAHAFIT_APP_ID } from "@/shared/lib/native/store-app";
import { env } from "@/env";

/**
 * Apple tokens of the members who sign in with Apple in the iOS app (better-auth's "apple" provider checks the identity
 * token, ui/apple-sign-in.ts). Apple asks apps to revoke them when the member deletes their account: right after
 * signing in, the app sends the one-time authorization code, which is traded here for a refresh token kept on the
 * member's Apple account row; deleteAccount revokes it. Needs the "Sign in with Apple" key of the Apple developer
 * account (APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY): without it nothing is kept and nothing is revoked, and
 * signing in works the same. See docs/app-ios.md.
 */

const APPLE = "https://appleid.apple.com";
export const APPLE_PROVIDER_ID = "apple";

/** A .p8 key pasted in Vercel: with its BEGIN/END lines or only the base64, on several lines or with "\n". */
export function normalizePrivateKey(raw: string): string {
  const text = raw.trim().replace(/\\n/g, "\n");
  if (text.includes("-----BEGIN")) return text;
  const body = text.replace(/\s+/g, "");
  return `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g)?.join("\n") ?? ""}\n-----END PRIVATE KEY-----`;
}

const base64url = (value: Buffer | string) => Buffer.from(value).toString("base64url");

function appleKey(): { teamId: string; keyId: string; privateKey: string } | null {
  const teamId = env.APPLE_TEAM_ID?.trim();
  const keyId = env.APPLE_KEY_ID?.trim();
  const privateKey = env.APPLE_PRIVATE_KEY?.trim();
  return teamId && keyId && privateKey ? { teamId, keyId, privateKey: normalizePrivateKey(privateKey) } : null;
}

export function appleKeyConfigured(): boolean {
  return appleKey() !== null;
}

/** The client secret of Apple's token endpoints: a JWT signed with the key (ES256), valid 5 minutes; null without the key. */
export function appleClientSecret(now: number = Date.now()): string | null {
  const key = appleKey();
  if (!key) return null;
  const iat = Math.floor(now / 1000);
  const header = base64url(JSON.stringify({ alg: "ES256", kid: key.keyId }));
  const payload = base64url(JSON.stringify({ iss: key.teamId, iat, exp: iat + 300, aud: APPLE, sub: SAHAFIT_APP_ID }));
  const signature = sign("sha256", Buffer.from(`${header}.${payload}`), { key: createPrivateKey(key.privateKey), dsaEncoding: "ieee-p1363" });
  return `${header}.${payload}.${base64url(signature)}`;
}

/** The "sub" claim of a JWT received from Apple itself (over HTTPS: no signature to check). */
function subjectOf(idToken: unknown): string | null {
  if (typeof idToken !== "string") return null;
  try {
    const claims = JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8")) as { sub?: unknown };
    return typeof claims.sub === "string" ? claims.sub : null;
  } catch {
    return null;
  }
}

async function postApple(path: "/auth/token" | "/auth/revoke", fields: Record<string, string>): Promise<Response> {
  return fetch(`${APPLE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams(fields),
    cache: "no-store",
  });
}

export type KeepAppleTokenResult = "kept" | "not_configured" | "no_apple_account" | "refused";

/**
 * Trades the authorization code the app received with the member's Apple sign-in for a refresh token, kept on their
 * Apple account row. The code must belong to that same Apple account (the "sub" of the tokens Apple sends back).
 */
export async function keepAppleRefreshToken(userId: string, code: string): Promise<KeepAppleTokenResult> {
  const secret = appleClientSecret();
  if (!secret) return "not_configured";
  const account = await prisma.account.findFirst({
    where: { userId, providerId: APPLE_PROVIDER_ID },
    select: { id: true, accountId: true },
  });
  if (!account) return "no_apple_account";
  const response = await postApple("/auth/token", { client_id: SAHAFIT_APP_ID, client_secret: secret, code, grant_type: "authorization_code" });
  if (!response.ok) return "refused";
  const body = (await response.json().catch(() => null)) as { refresh_token?: unknown; id_token?: unknown } | null;
  if (typeof body?.refresh_token !== "string" || subjectOf(body.id_token) !== account.accountId) return "refused";
  await prisma.account.update({ where: { id: account.id }, data: { refreshToken: body.refresh_token } });
  return "kept";
}

/**
 * Revokes the Apple tokens kept for this member (before their account is deleted). Never throws: the deletion goes on
 * whatever Apple answers. Returns how many were revoked.
 */
export async function revokeAppleTokens(userId: string): Promise<number> {
  try {
    const accounts = await prisma.account.findMany({
      where: { userId, providerId: APPLE_PROVIDER_ID, refreshToken: { not: null } },
      select: { refreshToken: true },
    });
    const secret = accounts.length > 0 ? appleClientSecret() : null;
    if (!secret) return 0;
    let revoked = 0;
    for (const { refreshToken } of accounts) {
      const response = await postApple("/auth/revoke", {
        client_id: SAHAFIT_APP_ID,
        client_secret: secret,
        token: refreshToken!,
        token_type_hint: "refresh_token",
      });
      if (response.ok) revoked += 1;
      else console.error("[auth] Apple token revocation answered", response.status);
    }
    return revoked;
  } catch (error) {
    console.error("[auth] Apple token revocation", error);
    return 0;
  }
}
