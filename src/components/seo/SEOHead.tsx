import React from "react";

import type { Metadata } from "next";

import { generateStructuredData, StructuredDataScript } from "@/shared/lib/structured-data";
import { getServerUrl } from "@/shared/lib/server-url";
import { languageAlternates, OG_LOCALE } from "@/shared/lib/page-metadata";
import { SiteConfig } from "@/shared/config/site-config";


interface SEOHeadProps {
  title?: string;
  description?: string;
  keywords?: string[];
  locale?: string;
  canonical?: string;
  ogImage?: string;
  ogType?: "website" | "article";
  noIndex?: boolean;
  structuredData?: {
    type: "Article" | "SoftwareApplication" | "Calculator";
    author?: string;
    datePublished?: string;
    dateModified?: string;
    calculatorData?: {
      calculatorType: "calorie" | "macro" | "bmi" | "heart-rate" | "heart-rate-zones" | "one-rep-max" | "rest-timer";
      inputFields: string[];
      outputFields: string[];
      formula?: string;
      accuracy?: string;
      targetAudience?: string[];
      relatedCalculators?: string[];
    };
  };
}

/** "/tools/bmi-calculator" from "https://saha-fit.com/fr/tools/bmi-calculator": the page, whatever its language. */
function pathWithoutLocale(canonical: string, baseUrl: string): string {
  const path = canonical.startsWith(baseUrl) ? canonical.slice(baseUrl.length) : new URL(canonical, baseUrl).pathname;
  return path.replace(/^\/(fr|en|es|pt|ru|zh-CN|ar)(?=\/|$)/, "").replace(/\/$/, "");
}

export function generateSEOMetadata({
  title,
  description,
  keywords = [],
  locale = "en",
  canonical,
  ogImage,
  ogType = "website",
  noIndex = false,
}: SEOHeadProps): Metadata {
  const baseUrl = getServerUrl();
  const fullTitle = title ? `${title}` : SiteConfig.title;
  const finalDescription = description || SiteConfig.description;
  const finalCanonical = canonical || baseUrl;
  const finalOgImage = ogImage || `${baseUrl}/images/default-og-image_${locale === "zh-CN" ? "zh" : locale}.jpg`;
  const allKeywords = [...SiteConfig.keywords, ...keywords];

  return {
    title: fullTitle,
    description: finalDescription,
    keywords: allKeywords,
    robots: noIndex
      ? {
          index: false,
          follow: false,
        }
      : {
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
    // The same page in the other languages (not their home pages)
    alternates: { canonical: finalCanonical, languages: languageAlternates(pathWithoutLocale(finalCanonical, baseUrl)) },
    openGraph: {
      title: fullTitle,
      description: finalDescription,
      url: finalCanonical,
      siteName: SiteConfig.title,
      locale: OG_LOCALE[locale] ?? "fr_FR",
      alternateLocale: Object.entries(OG_LOCALE)
        .filter(([code]) => code !== locale)
        .map(([, ogLocale]) => ogLocale),
      images: [
        {
          url: finalOgImage,
          width: SiteConfig.seo.ogImage.width,
          height: SiteConfig.seo.ogImage.height,
          alt: title || SiteConfig.title,
        },
      ],
      type: ogType,
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description: finalDescription,
      images: [
        {
          url: finalOgImage,
          width: SiteConfig.seo.ogImage.width,
          height: SiteConfig.seo.ogImage.height,
          alt: title || SiteConfig.title,
        },
      ],
    },
  };
}

interface SEOScriptsProps extends SEOHeadProps {
  children?: React.ReactNode;
  /** Kept for the callers: the hreflang alternates now come with the page's metadata (generateSEOMetadata) */
  hreflangPath?: string;
}

export function SEOScripts({
  title,
  description,
  locale = "en",
  canonical,
  ogImage,
  structuredData,
  children,
}: SEOScriptsProps) {
  const baseUrl = getServerUrl();
  const finalCanonical = canonical || baseUrl;
  const finalOgImage = ogImage || `${baseUrl}/images/default-og-image_${locale === "zh-CN" ? "zh" : locale}.jpg`;

  let structuredDataObj;
  if (structuredData) {
    structuredDataObj = generateStructuredData({
      type: structuredData.type,
      locale,
      title,
      description,
      url: finalCanonical,
      image: finalOgImage,
      author: structuredData.author,
      datePublished: structuredData.datePublished,
      dateModified: structuredData.dateModified,
      calculatorData: structuredData.calculatorData,
    });
  }

  return (
    <>
      {structuredDataObj && <StructuredDataScript data={structuredDataObj} />}
      {children}
    </>
  );
}
