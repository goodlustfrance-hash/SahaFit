import { findObjectionableText } from "@/features/coach/model/objectionable-text";

interface NewAccountName {
  name?: unknown;
  firstName?: unknown;
  lastName?: unknown;
  email?: unknown;
}

/**
 * The names a new account is created with. A Google sign-up copies the Google profile's names as they are, without the
 * word filter of the sign-up form (signup.action.ts), and a coach's name is shown to their students. An objectionable
 * one does not block the sign-up (nothing on SahaFit lets the member change their Google profile): the account gets
 * what an account without a name has, its e-mail address as the name (as better-auth names a new Apple account) and
 * no first or last name, so every page shows it like any nameless account. A name set later is checked by update.before.
 */
export function acceptableSignUpName<T extends NewAccountName>(user: T): T {
  const names = [user.name, user.firstName, user.lastName].filter((value): value is string => typeof value === "string");
  if (findObjectionableText(...names) === null) return user;
  return { ...user, name: typeof user.email === "string" ? user.email : "", firstName: "", lastName: "" };
}
