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

/** How the account was made, from the auth endpoint that created it. */
export function signupMethod(path: string | undefined): string {
  if (!path) return "Inconnue";
  if (path.includes("sign-up/email")) return "E-mail et mot de passe";
  if (path.includes("callback") || path.includes("social")) return "Google";
  return path;
}

export function signupName(user: NewUser): string {
  return [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.name?.trim() || "(sans nom)";
}

/**
 * Tells the SahaFit team about a new account (name, e-mail, how and when). Never fails the sign-up: an e-mail that
 * cannot leave (no SMTP server, mailbox down) is only logged.
 */
export async function notifyNewSignup(user: NewUser, path?: string): Promise<void> {
  try {
    const name = signupName(user);
    const method = signupMethod(path);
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
