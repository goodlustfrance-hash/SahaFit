import { Heading, Section, Text } from "@react-email/components";

import { BaseEmailLayout } from "./utils/BaseEmailLayout";

import { SiteConfig } from "@/shared/config/site-config";

export interface NewSignupEmailProps {
  name: string;
  email: string;
  /** How the account was made: "E-mail et mot de passe", "Google"… */
  method: string;
  /** Date and time of the sign-up, already written out. */
  date: string;
  /** Number of accounts with this one, when known. */
  total: number | null;
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <Text className="text-text m-0 py-1 text-base leading-relaxed">
    <strong>{label} :</strong> {value}
  </Text>
);

/** To the SahaFit team: somebody just created an account. */
export const NewSignupEmail = ({ name, email, method, date, total }: NewSignupEmailProps) => (
  <BaseEmailLayout previewText={`Nouvelle inscription sur ${SiteConfig.title} : ${name} (${email})`}>
    <Heading className="mb-6 text-center text-2xl font-semibold text-gray-900">Nouvelle inscription 🎉</Heading>
    <Section>
      <Row label="Nom" value={name} />
      <Row label="E-mail" value={email} />
      <Row label="Inscription via" value={method} />
      <Row label="Date" value={date} />
    </Section>
    {total !== null && (
      <Section className="mt-4">
        <Text className="text-lightText text-sm leading-normal">
          {SiteConfig.title} compte désormais {total.toLocaleString("fr-FR")} comptes.
        </Text>
      </Section>
    )}
  </BaseEmailLayout>
);
