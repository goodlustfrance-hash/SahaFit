import { Inter, Permanent_Marker } from "next/font/google";
import { rtlLocales } from "locales/types";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Providers } from "app/[locale]/providers";

import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";

import { cn } from "@/shared/lib/utils";
import { generateStructuredData, StructuredDataScript } from "@/shared/lib/structured-data";
import { getServerUrl } from "@/shared/lib/server-url";
import { SiteConfig } from "@/shared/config/site-config";
import { getLocalizedMetadata } from "@/shared/config/localized-metadata";
import { WorkoutSessionsSynchronizer } from "@/features/workout-session/ui/workout-sessions-synchronizer";
import { FavoriteExercisesSynchronizer } from "@/features/workout-builder/model/favorite-exercises-synchronizer";
import { ThemeSynchronizer } from "@/features/theme/ui/ThemeSynchronizer";
import { RunBackgroundServices } from "@/features/running/service/run-background-services";
import { NativeAppServices } from "@/features/native-app/ui/native-app-services";
import { HiitOfflinePreparer } from "@/features/hiit/ui/hiit-offline-preparer";
import { env } from "@/env";
import { TailwindIndicator } from "@/components/utils/TailwindIndicator";
import { NextTopLoader } from "@/components/ui/next-top-loader";
import { SplashScreen } from "@/components/pwa/SplashScreen";
import { ServiceWorkerRegistration } from "@/components/pwa/ServiceWorkerRegistration";

import "@/shared/styles/globals.css";

/**
 * The only viewport tag of the page. Written by hand in <head>, Next added its own default one after it, and iOS kept
 * that last one: without viewport-fit=cover, env(safe-area-inset-*) is 0 in the iPhone app, which then drew the header
 * under the status bar and the bottom bar under the home indicator.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

/** Open Graph locale of each language of the site. */
const OG_LOCALE: Record<string, string> = { fr: "fr_FR", en: "en_US", es: "es_ES", pt: "pt_PT", ru: "ru_RU", "zh-CN": "zh_CN", ar: "ar_AR" };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const localizedData = getLocalizedMetadata(locale);

  return {
    title: {
      default: localizedData.title,
      template: `%s | ${localizedData.title}`,
    },
    description: localizedData.description,
    keywords: localizedData.keywords as unknown as string[],
    applicationName: localizedData.applicationName,
    category: localizedData.category,
    classification: localizedData.classification,
    metadataBase: new URL(getServerUrl()),
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-snippet": -1,
        "max-image-preview": "large",
        "max-video-preview": -1,
      },
    },
    verification: {
      google: process.env.GOOGLE_SITE_VERIFICATION,
    },
    // No url here: every page gives its own (shared/lib/page-metadata.ts), the home page's would make it a duplicate
    openGraph: {
      title: localizedData.title,
      description: localizedData.description,
      siteName: SiteConfig.title,
      locale: OG_LOCALE[locale] ?? "fr_FR",
      alternateLocale: Object.entries(OG_LOCALE)
        .filter(([code]) => code !== locale)
        .map(([, ogLocale]) => ogLocale),
      // The share image of the page's language only
      images: [
        {
          url: `${getServerUrl()}/images/default-og-image_${locale === "zh-CN" ? "zh" : locale}.jpg`,
          width: SiteConfig.seo.ogImage.width,
          height: SiteConfig.seo.ogImage.height,
          alt: localizedData.ogAlt,
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: localizedData.title,
      description: localizedData.description,
      images: [
        {
          url: `${getServerUrl()}/images/default-og-image_${locale === "zh-CN" ? "zh" : locale}.jpg`,
          width: SiteConfig.seo.ogImage.width,
          height: SiteConfig.seo.ogImage.height,
          alt: localizedData.ogAlt,
        },
      ],
    },
    // No canonical nor hreflang here: inherited, they would point every page to the home page (pageMetadata gives them)
    authors: [{ name: SiteConfig.company.name, url: getServerUrl() }],
    creator: SiteConfig.company.name,
    publisher: SiteConfig.company.name,
    formatDetection: {
      email: false,
      address: false,
      telephone: false,
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: SiteConfig.title,
    },
    icons: {
      icon: [
        { url: "/images/favicon-32x32.png", sizes: "32x32", type: "image/png" },
        { url: "/images/favicon-16x16.png", sizes: "16x16", type: "image/png" },
        { url: "/images/favicon.ico", type: "image/x-icon" },
      ],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
      shortcut: "/images/favicon.ico",
    },
    other: {
      "msapplication-TileColor": "#f59e0b",
      "msapplication-TileImage": "/android-chrome-192x192.png",
    },
  };
}

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const permanentMarker = Permanent_Marker({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-permanent-marker",
  display: "swap",
});

export const preferredRegion = ["fra1", "sfo1", "iad1"];

interface RootLayoutProps {
  params: Promise<{ locale: string }>;
  children: ReactNode;
}

export default async function RootLayout({ params, children }: RootLayoutProps) {
  const { locale } = await params;
  // Generate structured data
  const websiteStructuredData = generateStructuredData({
    type: "WebSite",
    locale,
  });

  const organizationStructuredData = generateStructuredData({
    type: "Organization",
    locale,
  });

  const webAppStructuredData = generateStructuredData({
    type: "WebApplication",
    locale,
  });

  return (
    <>
      <html className="h-full" dir={rtlLocales.includes(locale) ? "rtl" : "ltr"} lang={locale} suppressHydrationWarning>
        <head>
          <meta charSet="UTF-8" />
          {/* PWA Meta Tags */}
          <meta content="yes" name="apple-mobile-web-app-capable" />
          <meta content="default" name="apple-mobile-web-app-status-bar-style" />
          <meta content="SahaFit" name="apple-mobile-web-app-title" />
          <meta content="yes" name="mobile-web-app-capable" />
          <meta content="#f59e0b" name="msapplication-TileColor" />
          <meta content="/android-chrome-192x192.png" name="msapplication-TileImage" />

          {/* PWA manifest of the page's language (app/[locale]/manifest.json): the only one of the page. Written here
              and not in the metadata, which Next may stream into the body, where browsers ignore a manifest link. */}
          <link href={`/${locale}/manifest.json`} rel="manifest" />


          <link as="style" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap" rel="preload" />


          {/* Theme color for PWA */}
          <meta content="#f59e0b" name="theme-color" />

          {/* Impact site verification */}
          {/* eslint-disable-next-line @typescript-eslint/ban-ts-comment */}
          {/* @ts-ignore */}
          <meta name="impact-site-verification" value="e6afc3fc-0dcd-4625-a8cd-282991d40164" />

          {/* Google Analytics 4 */}
          {env.NEXT_PUBLIC_GA4_MEASUREMENT_ID && (
            <>
              <script async src={`https://www.googletagmanager.com/gtag/js?id=${env.NEXT_PUBLIC_GA4_MEASUREMENT_ID}`} />
              <script
                dangerouslySetInnerHTML={{
                  __html: `
                    window.dataLayer = window.dataLayer || [];
                    function gtag(){dataLayer.push(arguments);}
                    gtag('js', new Date());
                    gtag('config', '${env.NEXT_PUBLIC_GA4_MEASUREMENT_ID}');
                  `,
                }}
              />
            </>
          )}

          {/* Structured Data */}
          <StructuredDataScript data={websiteStructuredData} />
          <StructuredDataScript data={organizationStructuredData} />
          <StructuredDataScript data={webAppStructuredData} />
        </head>

        <body
          className={cn(
            "flex items-center justify-center min-h-screen w-full max-sm:p-0 max-sm:min-h-full bg-base-200 dark:bg-[#18181b] dark:text-gray-200 antialiased",
            "bg-hero-light dark:bg-hero-dark",
            GeistMono.variable,
            GeistSans.variable,
            inter.variable,
            permanentMarker.variable,
          )}
          suppressHydrationWarning
        >
          <Providers locale={locale}>
            <SplashScreen />
            <ServiceWorkerRegistration />
            <FavoriteExercisesSynchronizer />
            <WorkoutSessionsSynchronizer />
            <RunBackgroundServices />
            <HiitOfflinePreparer />
            <NativeAppServices />
            <ThemeSynchronizer />
            <NextTopLoader color="#f59e0b" delay={100} showSpinner={false} />

            {/* Store apps: the page draws under the status bar (iOS contentInset "never"; Android WebView 140+ passes its
                inset through with viewport-fit=cover). This band, in the header's colours, stays under the clock and the
                battery and hides what scrolls there: its colour follows the theme like their icons do (NativeAppServices).
                The pt of the next div puts the page below it. In a browser the inset is 0: nothing shows. */}
            <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[45] h-[env(safe-area-inset-top)] bg-base-100 dark:bg-black" />

            {/* Computers (lg): the app takes the whole screen */}
            <div className="flex items-center justify-center min-h-screen w-full max-sm:min-h-full pt-[env(safe-area-inset-top)] lg:items-stretch">
              <div className="flex items-start gap-2 w-full max-sm:gap-0 justify-center lg:items-stretch">
                <div className="min-w-0 sm:min-w-auto w-full sm:w-auto lg:w-full">{children}</div>
              </div>
            </div>

            <TailwindIndicator />
          </Providers>
        </body>
      </html>
    </>
  );
}
