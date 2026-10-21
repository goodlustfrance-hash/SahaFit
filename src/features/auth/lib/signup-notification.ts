import { NewSignupEmail } from "@emails/NewSignupEmail";

import { prisma } from "@/shared/lib/prisma";
import { sendEmail } from "@/shared/lib/mail/sendEmail";
import { SiteConfig } from "@/shared/config/site-config";

interface NewUser {
  name?: string | null;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  createdAt?: Date;
}

/** Who is told about a new account: the admin and the contact address of SahaFit. */
export const SIGNUP_NOTIFICATION_RECIPIENTS = [SiteConfig.email.admin, SiteConfig.email.contact];

export type SignupMethodKey = "email" | "google" | "apple" | "other";

/**
 * How the account was made, from the auth endpoint that created it and, for a social sign-in, the provider it names
 * (the body of /sign-in/social, the :id of /callback/:id). Apple is only offered in the iPhone app; Google's web flow
 * comes back through its callback.
 */
export function signupMethodKey(path: string | undefined, provider?: string): SignupMethodKey {
  if (path?.includes("sign-up/email")) return "email";
  if (provider === "apple") return "apple";
  if (provider === "google") return "google";
  if (path && (path.includes("callback") || path.includes("social"))) return "google";
  return "other";
}

const SIGNUP_METHOD_LABELS: Record<Exclude<SignupMethodKey, "other">, string> = {
  email: "E-mail et mot de passe",
  google: "Google",
  apple: "Apple",
};

/** How the account was made, in the admin's words. */
export function signupMethod(path: string | undefined, provider?: string): string {
  if (!path) return "Inconnue";
  const key = signupMethodKey(path, provider);
  return key === "other" ? path : SIGNUP_METHOD_LABELS[key];
}

/** The provider a social sign-in names, from better-auth's endpoint context (null for the e-mail sign-up). */
export function signupProvider(context: unknown): string | undefined {
  const { body, params } = (context ?? {}) as { body?: { provider?: unknown }; params?: { id?: unknown } };
  const provider = body?.provider ?? params?.id;
  return typeof provider === "string" ? provider : undefined;
}

export function signupName(user: NewUser): string {
  return [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.name?.trim() || "(sans nom)";
}

/**
 * Tells the SahaFit team about a new account (name, e-mail, how and when). Never fails the sign-up: an e-mail that
 * cannot leave (no SMTP server, mailbox down) is only logged.
 */
export async function notifyNewSignup(user: NewUser, path?: string, provider?: string): Promise<void> {
  try {
    const name = signupName(user);
    const method = signupMethod(path, provider);
    const date = `${(user.createdAt ?? new Date()).toLocaleString("fr-FR", { timeZone: "UTC", dateStyle: "short", timeStyle: "short" })} UTC`;
    const total = await prisma.user.count().catch(() => null);
    await sendEmail({
      from: SiteConfig.email.from,
      to: SIGNUP_NOTIFICATION_RECIPIENTS.join(", "),
      subject: `Nouvelle inscription SahaFit : ${name}`,
      text: `Nouvelle inscription sur SahaFit.\nNom : ${name}\nE-mail : ${user.email}\nInscription via : ${method}\nDate : ${date}${
        total === null ? "" : `\nNombre de comptes : ${total}`
      }`,
      react: NewSignupEmail({ name, email: user.email, method, date, total }),
    });
  } catch (error) {
    console.error("Sign-up notification not sent:", error);
  }
}
