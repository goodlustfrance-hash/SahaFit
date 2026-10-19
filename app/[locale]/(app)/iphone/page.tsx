import { redirect } from "next/navigation";
import { headers } from "next/headers";

import type { Metadata } from "next";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { paths } from "@/shared/constants/paths";
import { IphonePage } from "@/features/iphone-web/ui/iphone-page";
import { iphonePageTexts } from "@/features/iphone-web/i18n/iphone-page-texts";
import { NotInIosApp } from "@/features/android-app/ui/not-in-ios-app";
import { downloadPageVisitor } from "@/features/android-app/model/visitor";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

type PageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = iphonePageTexts(locale);
  return pageMetadata({ locale, path: paths.iphone, title: t.meta_title, description: t.meta_description });
}

/**
 * saha-fit.com/iphone: SahaFit in Safari on an iPhone, added to the home screen, open without an account. Rendered for
 * each request from the user agent: the iPhone app goes back home before any of it is sent, since the page sends members
 * to the site's plans (Apple guideline 3.1.1).
 */
export default async function IphoneRoute({ params }: PageProps) {
  const { locale } = await params;
  const visitor = downloadPageVisitor((await headers()).get("user-agent"));
  if (visitor === "ios-app") redirect(`/${locale}`);
  const user = await serverAuth();

  return (
    <NotInIosApp homeHref={`/${locale}`}>
      <IphonePage locale={locale} signedIn={user !== null} visitor={visitor} />
    </NotInIosApp>
  );
}
