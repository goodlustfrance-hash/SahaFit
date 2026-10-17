"use client";

import Link from "next/link";
import { useCurrentLocale, useI18n } from "locales/client";

import { cn } from "@/shared/lib/utils";
import { paths } from "@/shared/constants/paths";

const linkClassName = "font-medium text-primary underline-offset-4 hover:underline";

interface SignUpConsentProps {
  className?: string;
}

/**
 * The age and terms notice, right under every way to create an account: the sign-up form and the Apple and Google
 * buttons, which create the account in one tap from the sign-in page too. Shown everywhere, the iPhone app included.
 */
export function SignUpConsent({ className }: SignUpConsentProps) {
  const t = useI18n();
  // With the page's language: in the iPhone app, a link without one would follow the phone's language instead
  const locale = useCurrentLocale();

  return (
    <p className={cn("text-muted-foreground text-center text-sm", className)}>
      {t("register_consent", {
        terms: (
          <Link className={linkClassName} href={`/${locale}${paths.terms}`}>
            {t("register_consent_terms")}
          </Link>
        ),
        privacy: (
          <Link className={linkClassName} href={`/${locale}${paths.privacy}`}>
            {t("register_consent_privacy")}
          </Link>
        ),
      })}
    </p>
  );
}
