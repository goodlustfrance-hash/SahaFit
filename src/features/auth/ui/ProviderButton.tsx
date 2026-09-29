"use client";

import { useSearchParams } from "next/navigation";
import { useI18n } from "locales/client";
import { useMutation } from "@tanstack/react-query";

import type { ReactNode } from "react";

import { getServerUrl } from "@/shared/lib/server-url";
import { isNativeApp } from "@/shared/lib/native/native-app";
import { authClient } from "@/features/auth/lib/auth-client";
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
    const response = await SocialLogin.login({ provider: "google", options: { scopes: ["email", "profile"] } });
    idToken = (response.result as { idToken?: string | null }).idToken;
  } catch {
    // Closed picker, no account chosen: nothing to report
    throw new SignInCancelled();
  }
  if (!idToken) throw new Error("no id token");
  const { error } = await authClient.signIn.social({ provider: "google", idToken: { token: idToken } });
  if (error) throw new Error(error.message ?? "sign-in refused");
}

export const ProviderButton = (props: ProviderButtonProps) => {
  const t = useI18n();

  const searchParams = useSearchParams();

  const authMutation = useMutation({
    mutationFn: async () => {
      const redirectUrl = searchParams.get("redirect");
      const callbackUrl = searchParams.get("callbackUrl");
      const defaultAction = props.action === "signup" ? "signup" : "signin";
      const defaultCallback = `${getServerUrl()}/?${defaultAction}=true`;
      const target = redirectUrl || callbackUrl || defaultCallback;

      if (isNativeApp()) {
        await nativeGoogleSignIn();
        window.location.assign(target);
        return;
      }

      await authClient.signIn.social({
        provider: "google",
        callbackURL: target,
      });
    },
  });

  const data = ProviderData[props.providerId];

  const traduction =
    props.action === "signin" ? t("commons.signin_with", { provider: data.name }) : t("commons.signup_with", { provider: data.name });
  const failed = authMutation.isError && !(authMutation.error instanceof SignInCancelled);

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
        <p className="mt-2 text-center text-sm font-semibold text-red-600 dark:text-red-400" role="alert">
          {t("error.signin_failed")}
        </p>
      )}
    </>
  );
};
