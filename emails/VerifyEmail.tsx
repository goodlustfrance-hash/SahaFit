import { Button, Heading, Hr, Link, Section, Text } from "@react-email/components";

import { BaseEmailLayout } from "./utils/BaseEmailLayout";

import { SiteConfig } from "@/shared/config/site-config";

interface VerifyEmailProps {
  url: string;
}

export const VerifyEmail = ({ url }: VerifyEmailProps) => (
  <BaseEmailLayout previewText={`Confirme ton adresse e-mail pour ${SiteConfig.title}`}>
    <Heading className="mb-6 text-center text-2xl font-semibold text-gray-900">Bienvenue sur {SiteConfig.title} !</Heading>

    <Section>
      <Text className="text-text text-base leading-relaxed">
        Merci pour ton inscription. Il ne reste qu&apos;une étape : confirme ton adresse e-mail en cliquant sur le bouton ci-dessous. Tu
        seras ensuite connecté automatiquement.
      </Text>
    </Section>

    <Section className="my-8 text-center">
      <Button
        className="inline-block rounded-md px-6 py-3 text-center text-sm font-bold no-underline"
        href={url}
        style={{ backgroundColor: SiteConfig.brand.primary, color: "#451a03" }}
      >
        Confirmer mon adresse e-mail
      </Button>
    </Section>

    <Section>
      <Text className="text-text text-base leading-relaxed">
        Si tu n&apos;es pas à l&apos;origine de cette inscription, ignore simplement cet e-mail.
      </Text>
    </Section>

    <Hr className="my-6 border-t" />

    <Section>
      <Text className="text-lightText text-sm leading-normal">Si le bouton ne fonctionne pas, copie ce lien dans ton navigateur :</Text>
      <Link className="block break-all text-sm hover:underline" href={url} style={{ color: SiteConfig.brand.primary }}>
        {url}
      </Link>
    </Section>
  </BaseEmailLayout>
);
