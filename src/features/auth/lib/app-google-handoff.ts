/**
 * Google sign-in of the store app through a Chrome tab: Google's sign-in page is refused inside the app's WebView and
 * the phone's own account picker depends on the signing key fingerprints registered in Google Cloud, so the app opens
 * the website's usual Google sign-in in a Chrome tab instead. The session made there is handed back to the app:
 *
 * 1. the app keeps a random `verifier` and puts its SHA-256 `challenge` in the sign-in's callback address;
 * 2. after Google, /api/app/google/done (in the Chrome tab) stores the session cookie under a one-time token and opens
 *    the app with `com.software4u.sahafit://auth?token=…`;
 * 3. the app calls /api/app/google/exchange with the token and its verifier: the cookie is set in the app's WebView.
 *
 * Another app catching the address only gets a token it cannot use without the verifier, which never left the app.
 */

/** Address that opens the store app (intent filter of MainActivity). */
export const APP_RETURN_URL = "com.software4u.sahafit://auth";

/** A one-time token or a verifier: 32 random bytes, base64url. */
const TOKEN_PATTERN = /^[\w-]{43}$/;

export const isHandoffToken = (value: unknown): value is string => typeof value === "string" && TOKEN_PATTERN.test(value);

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** 32 random bytes (a verifier on the phone, a one-time token on the server). */
export function randomHandoffToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
}

/** SHA-256 of the verifier, base64url: what travels through Google and the Chrome tab. */
export async function handoffChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

/** Where the app goes after signing in: a page of the site only (never another site). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}

export type AppReturn = { token: string } | { error: string };

/** The address the app was opened with, when it is the end of a Google sign-in. */
export function parseAppReturn(url: string): AppReturn | null {
  if (!url.startsWith(APP_RETURN_URL)) return null;
  const query = url.slice(APP_RETURN_URL.length).replace(/^\/?\??/, "");
  const params = new URLSearchParams(query);
  const token = params.get("token");
  if (isHandoffToken(token)) return { token };
  return { error: params.get("error") || "unknown" };
}
