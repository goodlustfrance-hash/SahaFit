import Link from "next/link";
import { headers } from "next/headers";
import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { isGalaxyStoreApp, storeBillingPlatformFromUserAgent } from "@/shared/lib/native/store-app";
import { storeName } from "@/features/billing/model/store";
import { Typography } from "@/components/ui/typography";

type PageProps = {
  params: Promise<{ locale: string }>;
};

type Translate = Awaited<ReturnType<typeof getI18n>>;

const SECTIONS = ["seller", "offers", "payment", "store", "renewal", "trial", "cancel", "withdrawal", "student", "coach", "credits", "changes", "law"] as const;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  return pageMetadata({
    locale,
    path: "/legal/sales",
    title: t("billing.terms.title"),
    description: t("site_pages.sales.meta_description"),
  });
}

/** The website's terms: payment on saha-fit.com and in the Android app (Stripe), and in the iPhone app. */
const websiteSections = (t: Translate) => SECTIONS.map((section) => ({ id: section, text: t(`billing.terms.${section}`) }));

/**
 * The Galaxy Store build's terms: the website's (it pays with Stripe), without the iPhone app's App Store purchases,
 * which it cannot make and which would name another store in the app (CLAUDE.md, "Galaxy Store Rules").
 */
const galaxySections = (t: Translate) =>
  SECTIONS.filter((section) => section !== "store").map((section) => ({
    id: section,
    text: section === "credits" ? t("billing.terms.credits_web") : t(`billing.terms.${section}`),
  }));

/**
 * The iPhone app's terms (App Store guideline 3.1.1): purchases go through the App Store only, so nothing describes the
 * website's payment, the website's student discount or the website's checkbox waiving the right of withdrawal. Only
 * the App Store is named. The Android app pays with Stripe and gets the website's terms.
 */
function storeSections(t: Translate) {
  // "the App Store" inside a sentence; the button keeps its own label ("Manage in App Store")
  const store = t("billing.terms_store.store_ios");
  const manage = t("billing.store.manage", { store: storeName("ios") });
  return [
    { id: "seller", text: t("billing.terms_store.seller", { store }) },
    { id: "offers", text: t("billing.terms_store.offers", { store }) },
    { id: "payment", text: t("billing.terms_store.payment", { store }) },
    { id: "account", text: t("billing.terms_store.account", { restore: t("billing.store.restore") }) },
    { id: "renewal", text: t("billing.terms_store.renewal_ios") },
    { id: "trial", text: t("billing.terms_store.trial_ios") },
    { id: "cancel", text: t("billing.terms_store.cancel_ios", { manage }) },
    { id: "refunds", text: t("billing.terms_store.refunds", { store }) },
    { id: "coach", text: t("billing.terms.coach") },
    { id: "credits", text: t("billing.terms_store.credits") },
    { id: "changes", text: t("billing.terms_store.changes", { store }) },
    { id: "law", text: t("billing.terms.law") },
  ];
}

/**
 * Terms of sale of the SahaFit subscriptions and AI credits (linked from the offers page, the credits shop and the
 * Stripe portal). The iPhone app and the Galaxy Store build (their user agents) get their own versions.
 */
export default async function SalesTermsPage({ params }: PageProps) {
  const { locale } = await params;
  const [t, requestHeaders] = await Promise.all([getI18n(), headers()]);
  const userAgent = requestHeaders.get("user-agent");
  const sections = storeBillingPlatformFromUserAgent(userAgent)
    ? storeSections(t)
    : isGalaxyStoreApp(userAgent)
      ? galaxySections(t)
      : websiteSections(t);

  return (
    <div className="bg-muted/50 py-12">
      <div className="container mx-auto max-w-4xl px-4">
        <header className="mb-8 text-center">
          <Typography className="mb-2 text-3xl md:text-4xl" variant="h1">
            {t("billing.terms.title")}
          </Typography>
          <p className="text-muted-foreground text-sm">{t("billing.terms.updated")}</p>
        </header>
        <ol className="space-y-4">
          {sections.map((section, index) => (
            <li className="rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" key={section.id}>
              <span className="me-2 font-black text-amber-600 dark:text-amber-400">{index + 1}.</span>
              {section.text}
            </li>
          ))}
        </ol>
        <p className="mt-8 text-center text-sm">
          <Link className="font-bold text-amber-700 dark:text-amber-300" href={`/${locale}/abonnement`}>
            {t("billing.page_title")}
          </Link>
        </p>
      </div>
    </div>
  );
}
