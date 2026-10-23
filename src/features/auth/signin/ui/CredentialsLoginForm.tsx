"use client";
import { useForm } from "react-hook-form";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useCurrentLocale, useI18n } from "locales/client";
import { Label } from "@radix-ui/react-label";
import { zodResolver } from "@hookform/resolvers/zod";

import { cn } from "@/shared/lib/utils";
import { paths } from "@/shared/constants/paths";
import { SignUpConsent } from "@/features/auth/ui/SignUpConsent";
import { ProviderButton } from "@/features/auth/ui/ProviderButton";
import { AppleSignInButton } from "@/features/auth/ui/AppleSignInButton";
import { loginSchema, LoginSchema } from "@/features/auth/signin/schema/signin.schema";
import { useSignIn } from "@/features/auth/signin/model/useSignIn";
import { signInErrorMessageKey } from "@/features/auth/lib/sign-in-error";
import { authQuery } from "@/features/auth/lib/auth-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function CredentialsLoginForm({ className, ...props }: React.ComponentPropsWithoutRef<"form">) {
  const t = useI18n();
  // Links with the page's language: in the iPhone app, one without would follow the phone's language
  const locale = useCurrentLocale();
  const searchParams = useSearchParams();
  const isResetSuccess = searchParams.get("reset") === "success";
  // Set by better-auth after a Google sign-in it refused, by the store app after a refused Google or Apple sign-in, and
  // by the session guard when a banned account is signed out (sign-in-error.ts)
  const signinError = signInErrorMessageKey(searchParams.get("error"));

  const { signIn } = useSignIn();

  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(loginSchema) });
  const { errors, isSubmitting } = formState;

  async function onSubmit(values: LoginSchema) {
    return signIn(values);
  }

  return (
    <div className="space-y-6">
      {signinError && (
        <Alert variant="error">
          <AlertDescription>{t(signinError)}</AlertDescription>
        </Alert>
      )}

      {isResetSuccess && (
        <Alert variant="success">
          <AlertDescription>{t("commons.password_reset_success")}</AlertDescription>
        </Alert>
      )}

      <form className={cn("flex flex-col gap-6", className)} onSubmit={handleSubmit(onSubmit)} {...props}>
        <div className="flex flex-col items-center gap-2 text-center">
          <h1 className="text-2xl font-bold">{t("commons.login_to_your_account_title")}</h1>
          <p className="text-muted-foreground text-balance text-sm">{t("commons.login_to_your_account_subtitle")}</p>
        </div>
        <div className="grid gap-6">
          <div className="grid gap-2">
            <Label htmlFor="email">{t("commons.email")}</Label>
            <Input id="email" placeholder="m@example.com" type="email" {...register("email")} aria-invalid={!!errors.email} />
            {errors.email && <p className="text-sm text-red-500">{errors.email.message}</p>}
          </div>
          <div className="grid gap-2">
            <div className="flex items-center">
              <Label htmlFor="password">{t("commons.password")}</Label>
              <a className="ms-auto text-sm underline-offset-4 hover:underline" href={`/${locale}/${paths.forgotPassword}`}>
                {t("commons.password_forgot")}
              </a>
            </div>
            <Input id="password" type="password" {...register("password")} aria-invalid={!!errors.password} />
            {errors.password && <p className="text-sm text-red-500">{errors.password.message}</p>}
          </div>
          <Button className="w-full" disabled={isSubmitting} size="large" type="submit">
            {isSubmitting ? t("commons.connecting") : t("commons.login")}
          </Button>
        </div>
      </form>

      {/* Two lines around the word: nothing crosses it, whatever the card's background */}
      <div className="flex items-center gap-3 text-xs uppercase text-muted-foreground">
        <span aria-hidden className="h-px flex-1 bg-slate-300 dark:bg-white/20" />
        <span>{t("commons.or")}</span>
        <span aria-hidden className="h-px flex-1 bg-slate-300 dark:bg-white/20" />
      </div>

      <AppleSignInButton action="signin" className="w-full" />
      <ProviderButton action="signin" className="w-full" providerId="google" variant="outline" />
      {/* The Apple and Google buttons also create an account in one tap */}
      <SignUpConsent />

      <div className="text-center text-sm">
        {t("commons.dont_have_account")}{" "}
        <Link 
          className="underline underline-offset-4" 
          href={`/${locale}/${paths.signUp}${authQuery(searchParams)}`}
        >
          {t("commons.signup")}
        </Link>
      </div>
    </div>
  );
}
