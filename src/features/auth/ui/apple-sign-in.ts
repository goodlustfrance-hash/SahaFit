"use client";

import { idTokenRefusalOf, SignInRefused } from "../lib/sign-in-error";
import { authClient } from "../lib/auth-client";

import type { AppleProviderResponse } from "@capgo/capacitor-social-login";

import { SAHAFIT_APP_ID } from "@/shared/lib/native/store-app";

/**
 * Sign in with Apple in the iOS app (App Store rule 4.8: an app that offers Google sign-in offers Apple's too). The
 * phone's Apple sheet gives an identity token (@capgo/capacitor-social-login, AuthenticationServices), which better-auth
 * checks against the app's bundle id and turns into the usual session cookie. Then, best effort: the name the phone
 * gave (only the first time, Apple's token has none) and the authorization code, traded by the server for the token
 * that deleting the account revokes (server/apple-tokens.server.ts).
 */

export class AppleSignInCancelled extends Error {}

interface NameUpdate {
  name: string;
  firstName: string;
  lastName: string;
}

/**
 * The name to give the account: the one the phone sent, when the account has none of its own yet (better-auth names a
 * new Apple account after its e-mail address). Null when there is nothing to change.
 */
export function appleNameUpdate(
  profile: { givenName?: string | null; familyName?: string | null } | null | undefined,
  user: { name?: string | null; email?: string | null } | null | undefined,
): NameUpdate | null {
  const firstName = profile?.givenName?.trim() ?? "";
  const lastName = profile?.familyName?.trim() ?? "";
  if (!firstName && !lastName) return null;
  const current = user?.name?.trim() ?? "";
  if (current && current !== user?.email) return null;
  return { name: [firstName, lastName].filter(Boolean).join(" "), firstName, lastName };
}

export async function nativeAppleSignIn(): Promise<void> {
  const { SocialLogin } = await import("@capgo/capacitor-social-login");
  // The client id only tells the plugin which provider to set up; the authorization code comes back as is
  await SocialLogin.initialize({ apple: { clientId: SAHAFIT_APP_ID, useProperTokenExchange: true } });
  let result: AppleProviderResponse;
  try {
    const response = await SocialLogin.login({ provider: "apple", options: { scopes: ["email", "name"] } });
    result = response.result as AppleProviderResponse;
  } catch (error) {
    // Closed sheet: nothing to report. Anything else is shown, with the plugin's reason.
    if ((error as { code?: string }).code === "USER_CANCELLED") throw new AppleSignInCancelled();
    throw new Error((error as Error)?.message || "Apple sign-in failed");
  }
  if (!result.idToken) throw new Error("no identity token");

  const { data, error } = await authClient.signIn.social({ provider: "apple", idToken: { token: result.idToken } });
  if (error) {
    // A suspended account, or an address to confirm first: the sign-in page explains it (SignInRefused)
    const refusal = idTokenRefusalOf(error);
    throw refusal ? new SignInRefused(refusal) : new Error(error.message ?? "sign-in refused");
  }

  const update = appleNameUpdate(result.profile, (data as { user?: { name?: string; email?: string } } | null)?.user);
  if (update) await authClient.updateUser(update).catch(() => undefined);

  const code = result.authorizationCode || result.accessToken?.token;
  if (code) {
    await fetch("/api/app/apple/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
      credentials: "same-origin",
    }).catch(() => undefined);
  }
}
