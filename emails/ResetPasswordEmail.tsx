import { Button, Heading, Link, Section, Text } from "@react-email/components";

import { BaseEmailLayout } from "./utils/BaseEmailLayout";

import { SiteConfig } from "@/shared/config/site-config";

interface ResetPasswordEmailProps {
  url: string;
}

export const ResetPasswordEmail = ({ url }: ResetPasswordEmailProps) => (
  <BaseEmailLayout previewText="Réinitialise ton mot de passe SahaFit">
    <Heading className="mb-4 text-2xl font-semibold text-gray-900">Nouveau mot de passe</Heading>
    <Section>
      <Text className="text-text text-base leading-relaxed">
        Tu as demandé à réinitialiser le mot de passe de ton compte {SiteConfig.title}. Clique sur le bouton pour en choisir un nouveau.
        Ce lien reste valable une heure.
      </Text>
    </Section>
    <Section className="my-8 text-center">
      <Button
        className="inline-block rounded-md px-6 py-3 text-center text-sm font-bold no-underline"
        href={url}
        style={{ backgroundColor: SiteConfig.brand.primary, color: "#451a03" }}
      >
        Choisir un nouveau mot de passe
      </Button>
    </Section>
    <Section>
      <Text className="text-text text-base leading-relaxed">
        Si tu n&apos;es pas à l&apos;origine de cette demande, ignore cet e-mail : ton mot de passe reste inchangé.
      </Text>
      <Text className="text-lightText text-sm leading-normal">Si le bouton ne fonctionne pas, copie ce lien dans ton navigateur :</Text>
      <Link className="block break-all text-sm" href={url} style={{ color: SiteConfig.brand.primary }}>
        {url}
      </Link>
    </Section>
  </BaseEmailLayout>
);
