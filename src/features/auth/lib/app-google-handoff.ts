/**
 * Google sign-in of the store app through a Chrome tab: Google's sign-in page is refused inside the app's WebView and
 * the phone's own account picker depends on the signing key fingerprints registered in Google Cloud, so the app opens
 * the website's usual Google sign-in in a Chrome tab instead. The session made there is handed back to the app:
 *
 * 1. the app keeps a random `verifier` and opens /api/app/google/start?challenge=… in the Chrome tab, with its SHA-256
 *    `challenge`: the sign-in starts in the tab itself, because better-auth (1.6) keeps its state in a cookie that the
 *    callback after Google must find, and the tab does not share the app's cookies. start also sets a cookie of its own
 *    in the tab with the challenge (Path=/api/app/google, 10 minutes);
 * 2. after Google, /api/app/google/done (in the Chrome tab) stores the session cookie under a one-time token and opens
 *    the app with `com.software4u.sahafit://auth?token=…`. Only in the tab that started this sign-in (start's cookie, same
 *    challenge) and with the session Google's answer has just made: a link to done opened in a browser that is merely
 *    signed in to the site hands nothing over;
 * 3. the app's page POSTs the token and its verifier to /api/app/google/exchange (JSON, same origin only): the cookie
 *    is set in the app's WebView. A plain link cannot do it, so nobody can sign another person's browser in to their own
 *    account by sending them a link (login CSRF).
 *
 * Another app catching the address only gets a token it cannot use without the verifier, which never left the app.
 */

/** Address that opens the store app (intent filter of MainActivity). */
export const APP_RETURN_URL = "com.software4u.sahafit://auth";

/** Where the Chrome tab starts the Google sign-in (with ?challenge=), and where Google's answer ends (done). */
export const APP_GOOGLE_START_PATH = "/api/app/google/start";
export const APP_GOOGLE_DONE_PATH = "/api/app/google/done";
/** Where the app's page trades the token for the session (POST, JSON). */
export const APP_GOOGLE_EXCHANGE_PATH = "/api/app/google/exchange";
/** The path of the cookie start sets in the tab: it goes back to these routes only. */
export const APP_GOOGLE_COOKIE_PATH = "/api/app/google";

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

/**
 * A path of the site, or null for anything else: another site ("//evil.example", "https://…"), a script
 * ("javascript:…"), or a path a browser would read as another site (it drops tabs and line breaks and reads "\\" as
 * "/", so "/\t/evil.example" opens evil.example).
 */
export function sitePath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return null;
  for (const char of next) {
    const code = char.charCodeAt(0);
    if (char === "\\" || code < 0x20 || code === 0x7f) return null;
  }
  return next;
}

/** Where the app goes after signing in: a page of the site only (never another site). */
export function safeNextPath(next: string | null | undefined): string {
  return sitePath(next) ?? "/";
}

/** The page a visitor asked to come back to after signing in or up (?redirect=, or ?callbackUrl=), when it is one of the site. */
export function requestedNextPath(params: { get(name: string): string | null }): string | null {
  return sitePath(params.get("redirect") || params.get("callbackUrl"));
}

/** better-auth takes a relative address in this form only (its origin check): anything else goes with the site's origin. */
const RELATIVE_CALLBACK = /^\/(?!\/|\\|%2f|%5c)[\w\-.+/@]*(?:\?[\w\-.+/=&%@]*)?$/i;

/** A relative address better-auth accepts as a callback. */
export const isRelativeAuthCallback = (callbackURL: string) => RELATIVE_CALLBACK.test(callbackURL);

/** A path of the site as better-auth's callbackURL (in the browser). */
export function authCallbackURL(path: string): string {
  return RELATIVE_CALLBACK.test(path) ? path : `${window.location.origin}${path}`;
}

/**
 * Where the e-mail confirmation link leads: the training profile, then (?next=) the page the visitor signed up from.
 * Only a page of the site, in a form better-auth accepts.
 */
export function onboardingCallback(next: string | null | undefined): string {
  const page = sitePath(next);
  const callback = page && page !== "/" ? `/onboarding?next=${encodeURIComponent(page)}` : "/onboarding";
  return RELATIVE_CALLBACK.test(callback) ? callback : "/onboarding";
}

const ONBOARDING_NEXT = "/onboarding?next=";

/**
 * The confirmation link's callbackURL, kept only when onboardingCallback made it. It comes back decoded once: better-auth
 * 1.2 put it in the link as is, so the page after "?next=" is read whole ("/fr/x"); 1.6 encodes it, so that page is
 * still encoded once ("%2Ffr%2Fx") and is decoded here.
 */
export function keptOnboardingCallback(callbackURL: string | null): string {
  if (!callbackURL?.startsWith(ONBOARDING_NEXT)) return "/onboarding";
  const next = callbackURL.slice(ONBOARDING_NEXT.length);
  if (next.startsWith("/")) return onboardingCallback(next);
  try {
    return onboardingCallback(decodeURIComponent(next));
  } catch {
    return "/onboarding";
  }
}

export type AppReturn = { token: string } | { error: string };

/** The address itself, then its query: a path after it is another way back (/billing, the end of a payment). */
const APP_RETURN_REST = /^\/?(?:\?(.*))?$/;

/** The address the app was opened with, when it is the end of a Google sign-in. */
export function parseAppReturn(url: string): AppReturn | null {
  if (!url.startsWith(APP_RETURN_URL)) return null;
  const rest = APP_RETURN_REST.exec(url.slice(APP_RETURN_URL.length));
  if (!rest) return null;
  const params = new URLSearchParams(rest[1] ?? "");
  const token = params.get("token");
  if (isHandoffToken(token)) return { token };
  return { error: params.get("error") || "unknown" };
}
