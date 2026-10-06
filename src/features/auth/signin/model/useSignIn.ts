import { useSearchParams } from "next/navigation";
import { useI18n } from "locales/client";

import { paths } from "@/shared/constants/paths";
import { LoginSchema } from "@/features/auth/signin/schema/signin.schema";
import { authClient } from "@/features/auth/lib/auth-client";
import { authCallbackURL, requestedNextPath } from "@/features/auth/lib/app-google-handoff";
import { brandedToast } from "@/components/ui/toast";

export const useSignIn = () => {
  const t = useI18n();
  const searchParams = useSearchParams();

  const signIn = async (values: LoginSchema) => {
    // Back to the page the visitor came from, when it is one of the site
    const next = requestedNextPath(searchParams);
    const callbackURL = next ? authCallbackURL(next) : `${paths.root}?signin=true`;

    const response = await authClient.signIn.email({
      email: values.email,
      password: values.password,
      callbackURL,
    });

    if (response?.error) {
      if (response.error.code === "EMAIL_NOT_VERIFIED") {
        // better-auth sends a fresh verification e-mail on this attempt
        brandedToast({ title: t("verify_email"), variant: "error" });
        return;
      }
      if (response.error.code === "BANNED_USER") {
        brandedToast({ title: t("error.account_banned"), variant: "error" });
        return;
      }
      brandedToast({ title: t("error.invalid_credentials"), variant: "error" });
      return;
    }
  };

  return {
    signIn,
  };
};
