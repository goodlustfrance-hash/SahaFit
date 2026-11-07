import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSessionCookie } from "better-auth/cookies";

import type { Metadata } from "next";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { paths } from "@/shared/constants/paths";
import { IphonePage } from "@/features/iphone-web/ui/iphone-page";
import { iphonePageTexts } from "@/features/iphone-web/i18n/iphone-page-texts";
import { NotInIosApp } from "@/features/android-app/ui/not-in-ios-app";
import { downloadPageVisitor, isHomeBoundVisitor } from "@/features/android-app/model/visitor";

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
 * to the site's plans (Apple guideline 3.1.1), and so does the Galaxy Store build, since the page links the APK's
 * download (Samsung rules 1.2.8 and 3.2.2) and names the App Store.
 */
export default async function IphoneRoute({ params }: PageProps) {
  const { locale } = await params;
  const requestHeaders = await headers();
  const visitor = downloadPageVisitor(requestHeaders.get("user-agent"));
  if (isHomeBoundVisitor(visitor)) redirect(`/${locale}`);
  // The session cookie only, like the home page: no database call on a public page, and a stale cookie only shows "Ouvrir SahaFit"
  // A plain Headers: better-auth does not read Next's read-only headers object
  const signedIn = Boolean(getSessionCookie(new Headers(requestHeaders)));

  return (
    <NotInIosApp homeHref={`/${locale}`}>
      <IphonePage locale={locale} signedIn={signedIn} visitor={visitor} />
    </NotInIosApp>
  );
}
