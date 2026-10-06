import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { getLocalizedMdx } from "@/shared/lib/mdx/load-mdx";

type PageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  return pageMetadata({ locale, path: "/about", title: t("site_pages.about.title"), description: t("site_pages.about.description") });
}

export default async function AboutPage({ params }: PageProps) {
  const { locale } = await params;
  const content = await getLocalizedMdx("about", locale);

  return (
    <div className="bg-muted/50 py-12 min-h-screen">
      <div className="container mx-auto max-w-3xl px-4">
        <div className="prose prose-neutral max-w-none dark:prose-invert">{content}</div>
      </div>
    </div>
  );
}
