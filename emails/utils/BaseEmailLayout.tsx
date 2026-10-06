import * as React from "react";
import { Body, Container, Head, Html, Img, Link, Preview, Section, Tailwind, Text } from "@react-email/components";

import { authEmailTexts } from "./auth-email-texts";

import { SiteConfig } from "@/shared/config/site-config";

interface BaseEmailLayoutProps {
  previewText: string;
  children: React.ReactNode;
  /** The recipient's language (header, sign-off, reading direction); French by default */
  locale?: string | null;
}

/** Public address used inside e-mails: the images must be reachable from the recipient's mailbox */
const publicUrl = (process.env.NEXT_PUBLIC_APP_URL || SiteConfig.prodUrl).replace(/\/$/, "");

const brand = SiteConfig.brand.primary; // amber
const gold = SiteConfig.brand.secondary;
const dark = "#0f0f10";
const textColor = "#1f2937";
const lightTextColor = "#6b7280";
const borderColor = "#e5e7eb";
// eslint-disable-next-line quotes
const fontFamily = 'Inter, "Helvetica Neue", Helvetica, Arial, sans-serif';

export const BaseEmailLayout = ({ previewText, children, locale }: BaseEmailLayoutProps) => {
  const texts = authEmailTexts(locale).layout;
  const lang = locale && locale in { fr: 1, en: 1, es: 1, pt: 1, ru: 1, "zh-CN": 1, ar: 1 } ? locale : "fr";
  return (
    <Html dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <Head />
      <Preview>{previewText}</Preview>
      <Tailwind
        config={{
          theme: {
            extend: {
              colors: { primary: brand, text: textColor, lightText: lightTextColor },
              fontFamily: { sans: [fontFamily] },
              borderColor: { DEFAULT: borderColor },
            },
          },
        }}
      >
        <Body className="mx-auto my-auto font-sans" style={{ backgroundColor: "#111113", margin: 0, padding: "24px 0" }}>
          <Container className="mx-auto max-w-lg overflow-hidden rounded-2xl" style={{ backgroundColor: "#ffffff", maxWidth: 560 }}>
            {/* Brand header: dark, with the full logo and the tagline */}
            <Section style={{ backgroundColor: dark, padding: "36px 24px 28px", textAlign: "center" }}>
              <Img
                alt="SahaFit"
                height="242"
                src={`${publicUrl}/sahafit-logo-splash.png`}
                style={{ margin: "0 auto", width: 280, height: "auto" }}
                width="280"
              />
              <Text style={{ color: gold, fontSize: 16, fontWeight: 600, margin: "18px 0 0", letterSpacing: 0.2 }}>{texts.tagline}</Text>
            </Section>
            <Section style={{ height: 4, backgroundColor: brand }} />

            {/* Email specific content */}
            <Section style={{ padding: "28px 32px 8px", color: textColor }}>{children}</Section>

            {/* Footer */}
            <Section style={{ padding: "16px 32px 28px", borderTop: `1px solid ${borderColor}` }}>
              <Text style={{ color: lightTextColor, fontSize: 13, lineHeight: "20px", margin: 0 }}>
                {texts.signoff}
                <br />
                {texts.team}
              </Text>
              <Text style={{ color: lightTextColor, fontSize: 11, lineHeight: "18px", margin: "14px 0 0" }}>
                © {new Date().getFullYear()} {SiteConfig.company.name} ·{" "}
                <Link href={publicUrl} style={{ color: brand }}>
                  {SiteConfig.domain}
                </Link>{" "}
                ·{" "}
                <Link href={`mailto:${SiteConfig.email.contact}`} style={{ color: brand }}>
                  {SiteConfig.email.contact}
                </Link>
              </Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};
