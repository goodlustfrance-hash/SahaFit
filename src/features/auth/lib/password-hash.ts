import { createHash, timingSafeEqual } from "crypto";

import { hashPassword, verifyPassword } from "better-auth/crypto";
import { createAuthMiddleware } from "better-auth/api";

/**
 * Account passwords. New hashes are better-auth's scrypt, with a random salt per password ("salt:key" in hex).
 * Accounts created before carry a legacy hash, sha256(BETTER_AUTH_SECRET + password) in hex: still accepted, and
 * rewritten as scrypt at the next successful sign-in (upgradeLegacyPasswordOnSignIn). BETTER_AUTH_SECRET must not
 * change while legacy hashes remain, or those accounts can no longer sign in.
 */

const LEGACY_HASH = /^[0-9a-f]{64}$/;
const SCRYPT_HASH = /^[0-9a-f]{32}:[0-9a-f]{128}$/;

export const isLegacyPasswordHash = (hash: string) => LEGACY_HASH.test(hash);

/** The legacy format, only to check the passwords of accounts not signed in since the switch. */
export const legacyPasswordHash = (password: string, secret: string) =>
  createHash("sha256")
    .update(secret + password)
    .digest("hex");

export function createPasswordHasher(secret: string) {
  return {
    hash: (password: string) => hashPassword(password),
    verify: async ({ hash, password }: { hash: string; password: string }) => {
      if (isLegacyPasswordHash(hash)) {
        return timingSafeEqual(Buffer.from(legacyPasswordHash(password, secret), "hex"), Buffer.from(hash, "hex"));
      }
      // Anything else than scrypt (a damaged row) is a wrong password, never a server error
      return SCRYPT_HASH.test(hash) && verifyPassword({ hash, password });
    },
  };
}

/**
 * After-hook of better-auth: once an email sign-in has succeeded, a legacy hash of that account is replaced by scrypt,
 * using the password the member just typed. A failure is logged and never blocks the sign-in (next time, then).
 */
export const upgradeLegacyPasswordOnSignIn = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== "/sign-in/email") return;
  const userId = ctx.context.newSession?.user.id;
  const password: unknown = ctx.body?.password;
  if (!userId || typeof password !== "string") return;
  try {
    const credential = (await ctx.context.internalAdapter.findAccounts(userId)).find((account) => account.providerId === "credential");
    if (!credential?.password || !isLegacyPasswordHash(credential.password)) return;
    await ctx.context.internalAdapter.updatePassword(userId, await ctx.context.password.hash(password));
  } catch (error) {
    console.error("[auth] Could not upgrade a legacy password hash", error);
  }
});
