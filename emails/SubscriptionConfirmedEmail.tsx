import { Button, Heading, Hr, Link, Section, Text } from "@react-email/components";

import { BaseEmailLayout } from "./utils/BaseEmailLayout";

import { SiteConfig } from "@/shared/config/site-config";

export interface SubscriptionConfirmedEmailProps {
  firstName: string | null;
  /** "SahaFit Premium mensuel", "SahaFit Coach Pro"... */
  planName: string;
  /** "12,99 € / mois", with the student discount already applied */
  price: string;
  /** End of the free trial, "5 octobre 2026 à 14:00"; null without a trial */
  trialEnd: string | null;
  /** Next payment, "5 novembre 2026"; null when Stripe has not given it */
  nextPayment: string | null;
  discountPercent: number | null;
  subscriptionUrl: string;
  termsUrl: string;
}

/**
 * Sent once when a subscription starts: the confirmation of the contract on a durable medium (with the waiver of the
 * withdrawal right the member ticked), and where to find the invoices. Stripe sends nothing when a free trial starts.
 */
export const SubscriptionConfirmedEmail = ({
  firstName,
  planName,
  price,
  trialEnd,
  nextPayment,
  discountPercent,
  subscriptionUrl,
  termsUrl,
}: SubscriptionConfirmedEmailProps) => (
  <BaseEmailLayout previewText={`Ton abonnement ${planName} est activé`}>
    <Heading className="mb-6 text-center text-2xl font-semibold text-gray-900">{firstName ? `Merci ${firstName} !` : "Merci !"}</Heading>

    <Section>
      <Text className="text-text text-base leading-relaxed">
        Ton abonnement <strong>{planName}</strong> est activé : tout ce qu&apos;il comprend est déjà débloqué dans l&apos;appli.
      </Text>
      <Text className="text-text text-base leading-relaxed">
        <strong>Prix :</strong> {price} TTC{discountPercent ? ` (remise élève de -${discountPercent} % comprise)` : ""}
        <br />
        {trialEnd ? (
          <>
            <strong>Essai gratuit</strong> jusqu&apos;au {trialEnd} : rien n&apos;est prélevé avant. Tu peux résilier d&apos;ici là
            sans rien payer.
          </>
        ) : (
          nextPayment && (
            <>
              <strong>Prochain prélèvement :</strong> le {nextPayment}.
            </>
          )
        )}
      </Text>
      <Text className="text-text text-base leading-relaxed">
        Chaque paiement t&apos;est confirmé par un reçu. Tes factures, ta carte et la résiliation (en quelques clics) se trouvent dans{" "}
        <strong>Mon abonnement → Gérer mon abonnement</strong>.
      </Text>
    </Section>

    <Section className="my-8 text-center">
      <Button
        className="inline-block rounded-md px-6 py-3 text-center text-sm font-bold no-underline"
        href={subscriptionUrl}
        style={{ backgroundColor: SiteConfig.brand.primary, color: "#451a03" }}
      >
        Voir mon abonnement
      </Button>
    </Section>

    <Hr className="my-6 border-t" />

    <Section>
      <Text className="text-lightText text-sm leading-normal">
        Avant le paiement, tu as accepté les{" "}
        <Link href={termsUrl} style={{ color: SiteConfig.brand.primary }}>
          conditions générales de vente
        </Link>
        , demandé l&apos;accès immédiat et renoncé à ton droit de rétractation de 14 jours (article L221-28 du Code de la consommation).
        Garde cet e-mail : il confirme ton abonnement.
      </Text>
      <Text className="text-lightText text-sm leading-normal">
        {SiteConfig.title} est édité par {SiteConfig.company.name}. Une question ?{" "}
        <Link href={`mailto:${SiteConfig.email.contact}`} style={{ color: SiteConfig.brand.primary }}>
          {SiteConfig.email.contact}
        </Link>
      </Text>
    </Section>
  </BaseEmailLayout>
);
