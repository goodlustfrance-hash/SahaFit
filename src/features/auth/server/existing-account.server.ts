import { prisma } from "@/shared/lib/prisma";

/**
 * Since better-auth 1.6, a sign-up with an address that already has an account gets the same answer as a new one (a
 * made-up account, no error), as long as the e-mail must be confirmed: the address cannot be tested that way. SahaFit's
 * sign-up forms keep saying that this e-mail already exists, so they look the address up first, as better-auth stores
 * it (in lower case).
 */
export async function emailHasAccount(email: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true } });
  return user !== null;
}

/** better-auth's error for an address that already has an account (its code in 1.2, then since 1.6). */
export function isEmailTakenError(error: unknown): boolean {
  const code = (error as { body?: { code?: unknown } } | null)?.body?.code;
  return code === "USER_ALREADY_EXISTS" || code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL";
}
