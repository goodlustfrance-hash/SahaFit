import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { getLocalizedMdx } from "@/shared/lib/mdx/load-mdx";
import { Typography } from "@/components/ui/typography";

type PageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  return pageMetadata({
    locale,
    path: "/legal/privacy",
    title: `${t("site_pages.privacy.title")} | SahaFit`,
    description: t("site_pages.privacy.meta_description"),
  });
}

export default async function PrivacyPolicyPage({ params }: PageProps) {
  const { locale } = await params;
  const [content, t] = await Promise.all([getLocalizedMdx("privacy-policy", locale), getI18n()]);

  return (
    <div className="bg-muted/50 py-12">
      <div className="container mx-auto max-w-4xl px-4">
        <header className="mb-10 text-center">
          <Typography className="mb-2 text-3xl md:text-4xl" variant="h1">
            {t("site_pages.privacy.title")}
          </Typography>
          <p className="text-muted-foreground text-base md:text-lg">{t("site_pages.privacy.subtitle")}</p>
        </header>

        <div className="prose prose-neutral max-w-none dark:prose-invert">{content}</div>
      </div>
    </div>
  );
}
