import { findObjectionableText } from "@/features/coach/model/objectionable-text";

interface NewAccountName {
  name?: unknown;
  firstName?: unknown;
  lastName?: unknown;
  email?: unknown;
}

/** What the header shows for an account without a name (displayName(), entities/user/lib/display-name.ts) */
function emailName(email: string): string {
  return email
    .split("@")[0]
    .replaceAll(".", " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

/**
 * The names a new account is created with. A Google sign-up copies the Google profile's names as they are, without the
 * word filter of the sign-up form (signup.action.ts), and a coach's name is shown to their students. An objectionable
 * one does not block the sign-up (nothing on SahaFit lets the member change their Google profile): the account is
 * named the way the header shows a nameless one, after the first part of its e-mail address ("karim.b@…" is
 * "Karim b"), never the whole address, and has no first or last name, so the coach's name of their programs and
 * invitations falls back to it. Empty when that part is objectionable too. A name set later is checked by update.before.
 */
export function acceptableSignUpName<T extends NewAccountName>(user: T): T {
  const names = [user.name, user.firstName, user.lastName].filter((value): value is string => typeof value === "string");
  if (findObjectionableText(...names) === null) return user;
  const placeholder = typeof user.email === "string" ? emailName(user.email) : "";
  return { ...user, name: findObjectionableText(placeholder) === null ? placeholder : "", firstName: "", lastName: "" };
}
