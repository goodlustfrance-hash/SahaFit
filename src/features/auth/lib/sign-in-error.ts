import { paths } from "@/shared/constants/paths";

/**
 * Why a sign-in with Google or Apple was refused, as the sign-in page explains it (its ?error=). better-auth sends the
 * member back with its own codes: in the address on the website and in the store app's browser tab, in its answer to
 * the phone's Google or Apple sheet. Any other refusal only says that the sign-in failed.
 * - "banned": a suspended account (the session guard's code, and better-auth 1.2's; 1.6 says BANNED_USER);
 * - "account_not_linked": an e-mail and password account has that address but never confirmed it, so better-auth (1.6
 *   and later) refuses to join Google or Apple to it: whoever made that account could otherwise sign in to it.
 */
export type SignInRefusal = "banned" | "account_not_linked";

/** The refusal behind an error code of better-auth, or null when it has no message of its own. */
export function signInRefusalOf(code: string | null | undefined): SignInRefusal | null {
  if (code === "banned" || code === "BANNED_USER") return "banned";
  if (code === "account_not_linked") return "account_not_linked";
  return null;
}

/**
 * The refusal in better-auth's answer to the ID token of the phone's Google or Apple sheet: an address whose account
 * cannot be joined comes back as OAUTH_LINK_ERROR with the message "account not linked".
 */
export function idTokenRefusalOf(error: { code?: string; message?: string } | null | undefined): SignInRefusal | null {
  if (error?.code === "OAUTH_LINK_ERROR" && error.message === "account not linked") return "account_not_linked";
  return signInRefusalOf(error?.code);
}

/** A sign-in through the phone's Google or Apple sheet that better-auth refused, for a reason the sign-in page explains. */
export class SignInRefused extends Error {
  constructor(readonly refusal: SignInRefusal) {
    super(refusal);
  }
}

export type SignInErrorMessageKey = "error.account_banned" | "error.account_not_linked" | "error.signin_failed";

/** What the sign-in page says for its ?error=: nothing without one, nor when the member closed Google's page. */
export function signInErrorMessageKey(error: string | null | undefined): SignInErrorMessageKey | null {
  if (!error || error === "access_denied") return null;
  const refusal = signInRefusalOf(error);
  if (refusal === "banned") return "error.account_banned";
  if (refusal === "account_not_linked") return "error.account_not_linked";
  return "error.signin_failed";
}

/** The sign-in page in a language, with the page to come back to afterwards and why a sign-in was refused. */
export function signInPagePath(locale: string, options: { next?: string | null; error?: SignInRefusal } = {}): string {
  const query = new URLSearchParams();
  if (options.next) query.set("redirect", options.next);
  if (options.error) query.set("error", options.error);
  const text = query.toString();
  return `/${locale}/${paths.signIn}${text ? `?${text}` : ""}`;
}
