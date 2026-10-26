import { Metadata } from "next";
import { getI18n } from "locales/server";

import type { CalculatorStructuredData } from "@/shared/lib/structured-data";

import { getServerUrl } from "@/shared/lib/server-url";
import { OneRepMaxCalculator } from "@/features/one-rep-max/ui/one-rep-max-calculator";
import { RelatedTools } from "@/components/tools/RelatedTools";
import { generateSEOMetadata, SEOScripts } from "@/components/seo/SEOHead";

const CALCULATOR_DATA: CalculatorStructuredData = {
  calculatorType: "one-rep-max",
  inputFields: ["load lifted", "repetitions", "unit"],
  outputFields: ["estimated one-rep max", "loads from 100% to 50% of 1RM", "repetitions per load", "training goal"],
  formula: "Average of Epley, Brzycki, Lombardi, Mayhew, O'Conner, Wathan and Lander",
  accuracy: "Best between 2 and 10 repetitions",
  targetAudience: ["strength athletes", "powerlifters", "bodybuilders", "fighters", "personal trainers"],
  relatedCalculators: ["calorie-calculator", "bmi-calculator", "heart-rate-zones"],
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();

  return generateSEOMetadata({
    title: t("one_rep_max.meta_title"),
    description: t("one_rep_max.meta_description"),
    keywords: t("one_rep_max.meta_keywords").split(/[,،]\s*/),
    locale,
    canonical: `${getServerUrl()}/${locale}/tools/one-rep-max`,
  });
}

/** One-rep max (1RM) calculator: open to everybody, like the other calculators. */
export default async function OneRepMaxPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getI18n();

  return (
    <>
      <SEOScripts
        canonical={`${getServerUrl()}/${locale}/tools/one-rep-max`}
        description={t("one_rep_max.meta_description")}
        hreflangPath="/tools/one-rep-max"
        locale={locale}
        structuredData={{ type: "Calculator", calculatorData: CALCULATOR_DATA }}
        title={t("one_rep_max.meta_title")}
      />
      <div className="min-h-screen bg-gradient-to-b from-amber-50 to-white dark:from-gray-900 dark:to-gray-800">
        <div className="container mx-auto max-w-3xl px-3 py-6 sm:px-4">
          <div className="mx-auto mb-8 max-w-2xl text-center">
            <h1 className="mb-3 text-3xl font-bold text-gray-900 dark:text-white sm:text-4xl">{t("one_rep_max.page_title")}</h1>
            <p className="text-lg text-gray-600 dark:text-gray-300">{t("one_rep_max.page_description")}</p>
          </div>

          <OneRepMaxCalculator />

          <section className="mt-10 rounded-3xl bg-white p-4 shadow-xl dark:bg-gray-800 sm:p-8">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">{t("one_rep_max.how_title")}</h2>
            <p className="mt-2 leading-relaxed text-gray-700 dark:text-gray-300">{t("one_rep_max.how_text")}</p>
          </section>

          <RelatedTools
            heading={t("tools.related_title")}
            tools={[
              { href: `/${locale}/tools/calorie-calculator`, label: t("tools.calorie-calculator.title") },
              { href: `/${locale}/tools/heart-rate-zones`, label: t("tools.heart-rate-zones.title") },
              { href: `/${locale}/tools/bmi-calculator`, label: t("tools.bmi-calculator.title") },
            ]}
          />
        </div>
      </div>
    </>
  );
}
