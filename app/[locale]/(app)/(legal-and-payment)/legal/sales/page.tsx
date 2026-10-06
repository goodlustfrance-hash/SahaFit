import Link from "next/link";
import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { Typography } from "@/components/ui/typography";

type PageProps = {
  params: Promise<{ locale: string }>;
};

const SECTIONS = ["seller", "offers", "payment", "store", "renewal", "trial", "cancel", "withdrawal", "student", "coach", "credits", "changes", "law"] as const;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  return pageMetadata({
    locale,
    path: "/legal/sales",
    title: `${t("billing.terms.title")} | SahaFit`,
    description: t("site_pages.sales.meta_description"),
  });
}

/** Terms of sale of the SahaFit subscriptions (linked from the offers page and from the Stripe portal). */
export default async function SalesTermsPage({ params }: PageProps) {
  const { locale } = await params;
  const t = await getI18n();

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
          {SECTIONS.map((section, index) => (
            <li className="rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" key={section}>
              <span className="me-2 font-black text-amber-600 dark:text-amber-400">{index + 1}.</span>
              {t(`billing.terms.${section}`)}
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
