"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ClipboardList, Dumbbell } from "lucide-react";
import { useI18n } from "locales/client";

import { signUpSchema } from "../schema/signup.schema";

import type { SignUpSchema } from "../schema/signup.schema";

import { cn } from "@/shared/lib/utils";
import { paths } from "@/shared/constants/paths";
import { SignUpConsent } from "@/features/auth/ui/SignUpConsent";
import { ProviderButton } from "@/features/auth/ui/ProviderButton";
import { AppleSignInButton } from "@/features/auth/ui/AppleSignInButton";
import { useSignUp } from "@/features/auth/signup/model/useSignUp";
import { authQuery } from "@/features/auth/lib/auth-query";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, useZodForm } from "@/components/ui/form";
import { Button } from "@/components/ui/button";



/** `source`: where the visitor's link came from (?ref=), already normalised by the page; sent with the form, never shown. */
export const SignUpForm = ({ source }: { source?: string }) => {
  const t = useI18n();
  const searchParams = useSearchParams();

  const form = useZodForm({
    schema: signUpSchema,
    defaultValues: { firstName: "", lastName: "", email: "", password: "", verifyPassword: "", accountType: "individual", source },
  });

  const { signUp } = useSignUp();
  const accountTypeLabels = {
    individual: { label: t("account_type.individual"), hint: t("account_type.individual_hint") },
    coach: { label: t("account_type.coach"), hint: t("account_type.coach_hint") },
  };

  async function onSubmit(values: SignUpSchema) {
    if (values.password !== values.verifyPassword) {
      form.setError("verifyPassword", {
        message: t("site_pages.reset.mismatch"),
      });
      return;
    }

    return signUp(values);
  }

  return (
    <>
      <Form
        className="max-w-lg space-y-4"
        form={form}
        onSubmit={async (values) => {
          return onSubmit(values);
        }}
      >
        <FormField
          control={form.control}
          name="accountType"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("account_type.question")}</FormLabel>
              <div className="grid grid-cols-2 gap-3" role="radiogroup">
                {(["individual", "coach"] as const).map((type) => (
                  <button
                    aria-checked={field.value === type}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-xl border-2 p-3 text-center transition-colors",
                      field.value === type
                        ? "border-amber-500 bg-amber-500/10"
                        : "border-slate-300 hover:border-amber-400 dark:border-slate-600",
                    )}
                    key={type}
                    onClick={() => field.onChange(type)}
                    role="radio"
                    type="button"
                  >
                    {type === "coach" ? <ClipboardList className="h-6 w-6 text-amber-500" /> : <Dumbbell className="h-6 w-6 text-amber-500" />}
                    <span className="font-semibold">{accountTypeLabels[type].label}</span>
                    <span className="text-xs text-muted-foreground">{accountTypeLabels[type].hint}</span>
                  </button>
                ))}
              </div>
              {field.value === "coach" && (
                <p className="text-sm text-muted-foreground">{t("account_type.coach_signup_note")}</p>
              )}
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="firstName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("commons.first_name")}</FormLabel>
                <FormControl>
                  <Input placeholder="John" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="lastName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("commons.last_name")}</FormLabel>
                <FormControl>
                  <Input placeholder="Doe" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("commons.email")}</FormLabel>
              <FormControl>
                <Input placeholder="john@doe.com" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("commons.password")}</FormLabel>
              <FormControl>
                <Input type="password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="verifyPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("commons.verify_password")}</FormLabel>
              <FormControl>
                <Input type="password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Counted with the new account in the anonymous totals of sign-ups by source (admin funnel) */}
        <input type="hidden" {...form.register("source")} />

        <Button className="w-full" size="large" type="submit">
          {t("commons.submit")}
        </Button>

        {/* Two lines around the word: nothing crosses it, whatever the card's background */}
        <div className="flex items-center gap-3 text-xs uppercase text-muted-foreground">
          <span aria-hidden className="h-px flex-1 bg-slate-300 dark:bg-white/20" />
          <span>{t("commons.or")}</span>
          <span aria-hidden className="h-px flex-1 bg-slate-300 dark:bg-white/20" />
        </div>
      </Form>
      <div className="mt-2 flex flex-col gap-2">
        <AppleSignInButton action="signup" />
        <ProviderButton action="signup" providerId="google" variant="default" />
      </div>
      <SignUpConsent className="mt-4" />
      
      <div className="mt-4 text-center text-sm">
        {t("commons.already_have_account")}{" "}
        <Link 
          className="underline underline-offset-4" 
          href={`/${paths.signIn}${authQuery(searchParams)}`}
        >
          {t("commons.login")}
        </Link>
      </div>
    </>
  );
};
