"use client";

import { useSearchParams } from "next/navigation";
import { useCurrentLocale, useI18n } from "locales/client";
import { useMutation } from "@tanstack/react-query";

import { AppleSignInCancelled, nativeAppleSignIn } from "./apple-sign-in";

import { getServerUrl } from "@/shared/lib/server-url";
import { useNativePlatform } from "@/shared/lib/native/use-native-app";
import { signInPagePath, SignInRefused } from "@/features/auth/lib/sign-in-error";
import { requestedNextPath } from "@/features/auth/lib/app-google-handoff";
import { Loader } from "@/components/ui/loader";
import { Button } from "@/components/ui/button";
import { AppleSvg } from "@/components/svg/AppleSvg";

interface AppleSignInButtonProps {
  action: "signin" | "signup";
  className?: string;
}

/**
 * "Sign in with Apple", only in the iOS app (nothing on the website or on Android), above the Google button as Apple's
 * rules ask (same size, at least as visible). Black on the light theme, white on the dark one, as Apple's guidelines
 * allow.
 */
export function AppleSignInButton({ action, className }: AppleSignInButtonProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const searchParams = useSearchParams();
  const platform = useNativePlatform();

  const mutation = useMutation({
    mutationFn: async () => {
      await nativeAppleSignIn();
      // Back to the page the visitor came from, when it is one of the site
      const target = requestedNextPath(searchParams) ?? `${getServerUrl()}/?${action}=true`;
      window.location.assign(target);
    },
    // A suspended account, or an address to confirm first: explained on the sign-in page
    onError: (error) => {
      if (error instanceof SignInRefused) {
        window.location.assign(signInPagePath(locale, { next: requestedNextPath(searchParams), error: error.refusal }));
      }
    },
  });

  if (platform !== "ios") return null;

  const label = action === "signin" ? t("commons.signin_with", { provider: "Apple" }) : t("commons.signup_with", { provider: "Apple" });
  const failed = mutation.isError && !(mutation.error instanceof AppleSignInCancelled) && !(mutation.error instanceof SignInRefused);

  return (
    <div className={className}>
      <Button className="w-full" disabled={mutation.isPending} onClick={() => mutation.mutate()} size="large" type="button" variant="black">
        {mutation.isPending ? <Loader size={16} /> : <AppleSvg size={16} />}
        <span className="ml-2 text-base">{label}</span>
      </Button>
      {failed && (
        <div className="mt-2 text-center" role="alert">
          <p className="text-sm font-semibold text-red-600 dark:text-red-400">{t("error.signin_failed")}</p>
          {mutation.error?.message && <p className="mt-1 break-words text-xs text-slate-500 dark:text-slate-400">{mutation.error.message}</p>}
        </div>
      )}
    </div>
  );
}
