import { Button, Column, Heading, Img, Link, Row, Section, Text } from "@react-email/components";

import { BaseEmailLayout } from "./utils/BaseEmailLayout";

import { SiteConfig } from "@/shared/config/site-config";

export interface ProgramSentEmailProps {
  coachName: string;
  programTitle: string;
  programUrl: string;
  /** The recipient already has an account (the program is in their programs), or has to create one first. */
  hasAccount: boolean;
  /** The coach's logo, sent with the e-mail as `cid:<coachLogoCid>`; null without a logo. */
  coachLogoCid: string | null;
}

/**
 * A coach sends a program to a client: the SahaFit header (BaseEmailLayout) and the coach's own logo, side by side
 * with their name, then the program and the way to it.
 */
export const ProgramSentEmail = ({ coachName, programTitle, programUrl, hasAccount, coachLogoCid }: ProgramSentEmailProps) => (
  <BaseEmailLayout previewText={`${coachName} t'a envoyé le programme ${programTitle}`}>
    <Section className="mb-6 rounded-2xl" style={{ backgroundColor: "#fffbeb", border: "1px solid #fde68a", padding: 16 }}>
      <Row>
        {coachLogoCid && (
          <Column style={{ width: 88, verticalAlign: "middle" }}>
            <Img
              alt={coachName}
              height="72"
              src={`cid:${coachLogoCid}`}
              style={{ width: 72, height: 72, objectFit: "contain", borderRadius: 12, backgroundColor: "#ffffff" }}
              width="72"
            />
          </Column>
        )}
        <Column style={{ verticalAlign: "middle" }}>
          <Text className="m-0 text-xs font-bold uppercase" style={{ color: "#b45309", letterSpacing: 1 }}>
            Ton coach
          </Text>
          <Text className="m-0 text-lg font-bold text-gray-900">{coachName}</Text>
        </Column>
      </Row>
    </Section>

    <Heading className="mb-4 text-center text-2xl font-semibold text-gray-900">{programTitle}</Heading>
    <Section>
      <Text className="text-text text-base leading-relaxed">
        {coachName} t&apos;a préparé ce programme sur {SiteConfig.title}.{" "}
        {hasAccount
          ? "Il est déjà dans tes programmes : ouvre-le pour commencer ta première séance."
          : "Crée ton compte SahaFit avec cette adresse e-mail : le programme t'attendra dans tes programmes, prêt à commencer."}
      </Text>
    </Section>

    <Section className="my-8 text-center">
      <Button
        className="inline-block rounded-md px-6 py-3 text-center text-sm font-bold no-underline"
        href={programUrl}
        style={{ backgroundColor: SiteConfig.brand.primary, color: "#451a03" }}
      >
        {hasAccount ? "Voir mon programme" : "Créer mon compte et voir le programme"}
      </Button>
    </Section>

    <Section>
      <Text className="text-lightText text-sm leading-normal">Si le bouton ne fonctionne pas, copie ce lien dans ton navigateur :</Text>
      <Link className="block break-all text-sm" href={programUrl} style={{ color: SiteConfig.brand.primary }}>
        {programUrl}
      </Link>
    </Section>
  </BaseEmailLayout>
);
