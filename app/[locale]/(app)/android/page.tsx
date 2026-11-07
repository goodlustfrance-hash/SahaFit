import { redirect } from "next/navigation";
import { headers } from "next/headers";

import type { Metadata } from "next";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { paths } from "@/shared/constants/paths";
import { NotInIosApp } from "@/features/android-app/ui/not-in-ios-app";
import { AndroidDownloadPage } from "@/features/android-app/ui/android-download-page";
import { getLatestAndroidRelease } from "@/features/android-app/server/latest-release.server";
import { downloadPageVisitor, isHomeBoundVisitor } from "@/features/android-app/model/visitor";
import { androidPageTexts } from "@/features/android-app/i18n/android-page-texts";

type PageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = androidPageTexts(locale);
  return pageMetadata({ locale, path: paths.androidApp, title: t.meta_title, description: t.meta_description });
}

/**
 * saha-fit.com/android: the download page of the Android app, open without an account. Rendered for each request from
 * the user agent: the iPhone app goes back home before any of it is sent (Apple guidelines 3.1.1 and 4.x), and so does
 * the Galaxy Store build, which is updated by its store only and never offers the APK (Samsung rules 1.1.8, 1.2.8 and
 * 3.2.2; the page also names Samsung, rule 3.2.3); the Android app from saha-fit.com gets its installed version instead
 * of the download.
 */
export default async function AndroidAppRoute({ params }: PageProps) {
  const { locale } = await params;
  const visitor = downloadPageVisitor((await headers()).get("user-agent"));
  if (isHomeBoundVisitor(visitor)) redirect(`/${locale}`);
  const read = await getLatestAndroidRelease();

  return (
    <NotInIosApp homeHref={`/${locale}`}>
      <AndroidDownloadPage
        locale={locale}
        release={read.status === "published" ? read.release : null}
        unavailable={read.status === "unavailable"}
        visitor={visitor}
      />
    </NotInIosApp>
  );
}
