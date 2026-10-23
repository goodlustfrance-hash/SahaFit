"use client";

import { signInRefusalOf } from "../lib/sign-in-error";
import { authClient } from "../lib/auth-client";
import { handoffChallenge, parseAppReturn, randomHandoffToken, safeNextPath } from "../lib/app-google-handoff";

import { nativePlatform } from "@/shared/lib/native/native-app";

/**
 * The store app's side of the Google sign-in through the phone's browser (a Chrome tab on Android, Safari on iOS; see
 * lib/app-google-handoff.ts): start it, then finish it when the phone opens the app again with the one-time token.
 */

const PENDING_KEY = "sahafit:google-handoff";
const PENDING_TTL_MS = 10 * 60 * 1000;

interface Pending {
  verifier: string;
  next: string;
  at: number;
}

/** The page to land on after signing in, as a path of the site (the button gives a full address). */
function pathOf(target: string): string {
  try {
    const url = new URL(target, window.location.origin);
    return url.origin === window.location.origin ? safeNextPath(url.pathname + url.search) : "/";
  } catch {
    return "/";
  }
}

function takePending(): Pending | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    localStorage.removeItem(PENDING_KEY);
    const pending = raw ? (JSON.parse(raw) as Pending) : null;
    return pending && Date.now() - pending.at < PENDING_TTL_MS ? pending : null;
  } catch {
    return null;
  }
}

/** Opens the website's Google sign-in in a Chrome tab; the app is opened again at the end (finishAppGoogleSignIn). */
export async function startAppGoogleSignIn(target: string): Promise<void> {
  const verifier = randomHandoffToken();
  const challenge = await handoffChallenge(verifier);
  localStorage.setItem(PENDING_KEY, JSON.stringify({ verifier, next: pathOf(target), at: Date.now() } satisfies Pending));
  const { data, error } = await authClient.signIn.social({
    provider: "google",
    callbackURL: `/api/app/google/done?challenge=${challenge}`,
    errorCallbackURL: "/api/app/google/done",
    disableRedirect: true,
  });
  const url = (data as { url?: string } | null)?.url;
  if (error || !url) throw new Error(error?.message || "Google sign-in is not available");
  const { Browser } = await import("@capacitor/browser");
  await Browser.open({ url, presentationStyle: "popover" });
}

/**
 * The phone opened the app with an address: when it ends a Google sign-in started here, the session is fetched for the
 * app. Without a sign-in in progress (an old launch address, a link from elsewhere) nothing happens. A closed Google
 * page (access_denied) stays silent; other failures show the sign-in error, with its own message for a suspended
 * account or an address to confirm first (sign-in-error.ts). On iOS the Safari page stays open above the app (Android
 * brings the app to the front): it is closed here.
 */
export function finishAppGoogleSignIn(url: string): void {
  const result = parseAppReturn(url);
  if (!result) return;
  if (nativePlatform() === "ios") {
    void import("@capacitor/browser").then(({ Browser }) => Browser.close()).catch(() => undefined);
  }
  const pending = takePending();
  if (!pending) return;
  if ("error" in result) {
    if (result.error !== "access_denied") window.location.assign(`/auth/signin?error=${signInRefusalOf(result.error) ?? "google_app"}`);
    return;
  }
  const params = new URLSearchParams({ token: result.token, verifier: pending.verifier, next: pending.next });
  window.location.assign(`/api/app/google/exchange?${params}`);
}
