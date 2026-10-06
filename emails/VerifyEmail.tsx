import { Button, Heading, Hr, Link, Section, Text } from "@react-email/components";

import { BaseEmailLayout } from "./utils/BaseEmailLayout";
import { authEmailTexts } from "./utils/auth-email-texts";

import { SiteConfig } from "@/shared/config/site-config";

interface VerifyEmailProps {
  url: string;
  /** The member's language; French by default */
  locale?: string | null;
}

export const VerifyEmail = ({ url, locale }: VerifyEmailProps) => {
  const texts = authEmailTexts(locale);
  return (
    <BaseEmailLayout locale={locale} previewText={texts.verify.preview}>
      <Heading className="mb-6 text-center text-2xl font-semibold text-gray-900">{texts.verify.heading}</Heading>

      <Section>
        <Text className="text-text text-base leading-relaxed">{texts.verify.body}</Text>
      </Section>

      <Section className="my-8 text-center">
        <Button
          className="inline-block rounded-md px-6 py-3 text-center text-sm font-bold no-underline"
          href={url}
          style={{ backgroundColor: SiteConfig.brand.primary, color: "#451a03" }}
        >
          {texts.verify.button}
        </Button>
      </Section>

      <Section>
        <Text className="text-text text-base leading-relaxed">{texts.verify.ignore}</Text>
      </Section>

      <Hr className="my-6 border-t" />

      <Section>
        <Text className="text-lightText text-sm leading-normal">{texts.fallback}</Text>
        <Link className="block break-all text-sm hover:underline" href={url} style={{ color: SiteConfig.brand.primary }}>
          {url}
        </Link>
      </Section>
    </BaseEmailLayout>
  );
};
