"use client";

import { useSearchParams } from "next/navigation";
import { useI18n } from "locales/client";
import { useMutation } from "@tanstack/react-query";

import { SignUpSchema } from "@/features/auth/signup/schema/signup.schema";
import { signUpAction } from "@/features/auth/signup/model/signup.action";
import { requestedNextPath } from "@/features/auth/lib/app-google-handoff";
import { brandedToast } from "@/components/ui/toast";

export const useSignUp = () => {
  const t = useI18n();
  const searchParams = useSearchParams();

  // The page the visitor came from (members-only page, coach program...). A coach then lands on the coach offers: the
  // coach tools come with a coach plan
  const nextFor = (values: SignUpSchema) => requestedNextPath(searchParams) ?? (values.accountType === "coach" ? "/abonnement?tab=coach" : null);

  const mutation = useMutation({
    mutationFn: async (values: SignUpSchema) => {
      if (values.password !== values.verifyPassword) {
        throw new Error("PASSWORD_MISMATCH");
      }

      // A page address too long to keep is dropped: the sign-up itself must not fail for it
      const next = nextFor(values);
      const result = await signUpAction({ ...values, next: next && next.length <= 500 ? next : undefined });

      if (result?.serverError) {
        throw new Error(result.serverError);
      }
      // Refused input: never shown as "check your inbox" when no account was made
      if (result?.validationErrors) {
        throw new Error("error.generic_error");
      }

      return result;
    },

    onSuccess: async (_result, values) => {
      // The account exists but cannot be used until the e-mail address is confirmed
      const redirectUrl = nextFor(values);
      window.location.href = `/auth/verify-request${redirectUrl ? `?redirect=${encodeURIComponent(redirectUrl)}` : ""}`;
    },

    onError: (error: unknown) => {
      const message = error instanceof Error ? t(error.message as keyof typeof t) : t("error.generic_error");

      brandedToast({ title: message, variant: "error" });
    },
  });

  return {
    signUp: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
};
