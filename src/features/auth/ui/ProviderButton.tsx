"use client";

import { useSearchParams } from "next/navigation";
import { useCurrentLocale, useI18n } from "locales/client";
import { useMutation } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";

import type { ReactNode } from "react";

import { getServerUrl } from "@/shared/lib/server-url";
import { isNativeApp } from "@/shared/lib/native/native-app";
import { startAppGoogleSignIn } from "@/features/auth/ui/app-google-sign-in";
import { idTokenRefusalOf, signInPagePath, SignInRefused } from "@/features/auth/lib/sign-in-error";
import { authClient } from "@/features/auth/lib/auth-client";
import { authCallbackURL, requestedNextPath } from "@/features/auth/lib/app-google-handoff";
import { Loader } from "@/components/ui/loader";
import { Button, ButtonProps } from "@/components/ui/button";
import { GoogleSvg } from "@/components/svg/GoogleSvg";

const ProviderData: Record<string, { icon: ReactNode; name: string }> = {
  google: {
    icon: <GoogleSvg size={16} />,
    name: "Google",
  },
};

type ProviderButtonProps = {
  providerId: string;
  variant: ButtonProps["variant"];
  action: "signin" | "signup";
  className?: string;
};

class SignInCancelled extends Error {}

/**
 * Google sign-in inside the store app: Google refuses its sign-in page in an app's WebView, so the phone's own Google
 * account picker gives an ID token (@capgo/capacitor-social-login, Credential Manager on Android), which better-auth
 * checks against the website's Google client id and turns into the usual session cookie.
 */
async function nativeGoogleSignIn(): Promise<void> {
  const config = (await (await fetch("/api/app/config")).json()) as { googleWebClientId: string };
  const { SocialLogin } = await import("@capgo/capacitor-social-login");
  await SocialLogin.initialize({ google: { webClientId: config.googleWebClientId } });
  let idToken: string | null | undefined;
  try {
    // No `scopes`: email, profile and openid are always requested, and extra scopes need a modified Android activity
    const response = await SocialLogin.login({ provider: "google", options: {} });
    idToken = (response.result as { idToken?: string | null }).idToken;
  } catch (error) {
    // Closed picker, no account chosen: nothing to report. Anything else is shown, with the plugin's reason.
    if ((error as { code?: string }).code === "USER_CANCELLED") throw new SignInCancelled();
    throw new Error((error as Error)?.message || "Google sign-in failed");
  }
  if (!idToken) throw new Error("no id token");
  const { error } = await authClient.signIn.social({ provider: "google", idToken: { token: idToken } });
  if (error) {
    // A suspended account, or an address to confirm first: the sign-in page explains it (SignInRefused)
    const refusal = idTokenRefusalOf(error);
    throw refusal ? new SignInRefused(refusal) : new Error(error.message ?? "sign-in refused");
  }
}

export const ProviderButton = (props: ProviderButtonProps) => {
  const t = useI18n();
  const locale = useCurrentLocale();

  const searchParams = useSearchParams();

  const authMutation = useMutation({
    mutationFn: async () => {
      // Back to the page the visitor came from, when it is one of the site
      const next = requestedNextPath(searchParams);
      const defaultAction = props.action === "signup" ? "signup" : "signin";
      const target = next ? authCallbackURL(next) : `${getServerUrl()}/?${defaultAction}=true`;

      if (isNativeApp()) {
        // The website's Google sign-in in a Chrome tab (no key fingerprint to register in Google Cloud); app builds
        // without the Browser plugin (1.0.0) keep the phone's account picker
        if (Capacitor.isPluginAvailable("Browser")) {
          await startAppGoogleSignIn(target);
          return;
        }
        await nativeGoogleSignIn();
        window.location.assign(target);
        return;
      }

      // A refused sign-in (suspended account, address to confirm first...) comes back to the sign-in page, which explains
      // it, instead of better-auth's own error page
      await authClient.signIn.social({
        provider: "google",
        callbackURL: target,
        errorCallbackURL: authCallbackURL(signInPagePath(locale, { next })),
      });
    },
    onError: (error) => {
      if (error instanceof SignInRefused) {
        window.location.assign(signInPagePath(locale, { next: requestedNextPath(searchParams), error: error.refusal }));
      }
    },
  });

  const data = ProviderData[props.providerId];

  const traduction =
    props.action === "signin" ? t("commons.signin_with", { provider: data.name }) : t("commons.signup_with", { provider: data.name });
  // A Google sign-in through the Chrome tab that could not be finished comes back with ?error=, shown by the form
  const failed = authMutation.isError && !(authMutation.error instanceof SignInCancelled) && !(authMutation.error instanceof SignInRefused);

  return (
    <>
      <Button
        className={props.className}
        onClick={() => {
          authMutation.mutate();
        }}
        size="large"
        variant="outline"
      >
        {authMutation.isPending ? <Loader size={16} /> : data.icon}
        <span className="ml-2 text-base">{traduction}</span>
      </Button>
      {failed && (
        <div className="mt-2 text-center" role="alert">
          <p className="text-sm font-semibold text-red-600 dark:text-red-400">{t("error.signin_failed")}</p>
          {/* In the store app, the reason given by Google helps support (wrong key, no account on the phone...) */}
          {isNativeApp() && authMutation.error?.message && (
            <p className="mt-1 break-words text-xs text-slate-500 dark:text-slate-400">{authMutation.error.message}</p>
          )}
        </div>
      )}
    </>
  );
};
