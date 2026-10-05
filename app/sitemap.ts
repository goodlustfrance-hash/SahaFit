import { MetadataRoute } from "next/types";

import { isMembersOnlyPath } from "@/shared/constants/access";
import { getSitemapData } from "@/features/programs/actions/get-sitemap-data.action";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://saha-fit.com";
  const currentDate = new Date().toISOString();

  // Static routes with locale support
  const locales = ["fr", "en", "es", "pt", "ru", "zh-CN", "ar"];

  const staticRoutes = [
    // Home page (root)
    {
      url: baseUrl,
      lastModified: currentDate,
      changeFrequency: "daily" as const,
      priority: 1.0,
    },
    // Home pages for all locales
    ...locales.map((locale) => ({
      url: `${baseUrl}/${locale}`,
      lastModified: currentDate,
      changeFrequency: "daily" as const,
      priority: 1.0,
    })),
    // Tools pages for all locales
    ...locales.map((locale) => ({
      url: `${baseUrl}/${locale}/tools`,
      lastModified: currentDate,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    // Workout builder for all locales (the home page links to it)
    ...locales.map((locale) => ({
      url: `${baseUrl}/${locale}/seance`,
      lastModified: currentDate,
      changeFrequency: "weekly" as const,
      priority: 0.9,
    })),
    // Cardio HIIT / Tabata timer for all locales
    ...locales.map((locale) => ({
      url: `${baseUrl}/${locale}/hiit`,
      lastModified: currentDate,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    // Follow-along weight-loss video sessions of the HIIT module
    ...locales.map((locale) => ({
      url: `${baseUrl}/${locale}/hiit/videos`,
      lastModified: currentDate,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    // Calorie calculator hub pages for all locales
    ...locales.map((locale) => ({
      url: `${baseUrl}/${locale}/tools/calorie-calculator`,
      lastModified: currentDate,
      changeFrequency: "weekly" as const,
      priority: 0.9,
    })),
    // Calorie calculator formula pages for all locales
    ...locales.flatMap((locale) =>
      [
        `${baseUrl}/${locale}/tools/calorie-calculator`,
        `${baseUrl}/${locale}/tools/calorie-calculator/mifflin-st-jeor-calculator`,
        `${baseUrl}/${locale}/tools/calorie-calculator/harris-benedict-calculator`,
        `${baseUrl}/${locale}/tools/calorie-calculator/katch-mcardle-calculator`,
        `${baseUrl}/${locale}/tools/calorie-calculator/cunningham-calculator`,
        `${baseUrl}/${locale}/tools/calorie-calculator/oxford-calculator`,
        `${baseUrl}/${locale}/tools/calorie-calculator/calorie-calculator-comparison`,
      ].map((url) => ({
        url,
        lastModified: currentDate,
        changeFrequency: "monthly" as const,
        priority: 0.85,
      })),
    ),

    // Heart rate calculator pages for all locales
    ...locales.flatMap((locale) =>
      [`${baseUrl}/${locale}/tools/heart-rate-zones`].map((url) => ({
        url,
        lastModified: currentDate,
        changeFrequency: "monthly" as const,
        priority: 0.85,
      })),
    ),

    // Offers (Premium and coach plans) and their terms of sale
    ...locales.flatMap((locale) =>
      [`${baseUrl}/${locale}/abonnement`, `${baseUrl}/${locale}/legal/sales`].map((url, index) => ({
        url,
        lastModified: currentDate,
        changeFrequency: "monthly" as const,
        priority: index === 0 ? 0.8 : 0.3,
      })),
    ),

    // The presentation page (/decouvrir) is the visitors' home page: listed through the home page only
    // One-rep max (1RM) calculator
    ...locales.map((locale) => ({
      url: `${baseUrl}/${locale}/tools/one-rep-max`,
      lastModified: currentDate,
      changeFrequency: "monthly" as const,
      priority: 0.85,
    })),

    // BMI calculator
    ...locales.flatMap((locale) =>
      [`${baseUrl}/${locale}/tools/bmi-calculator`].map((url) => ({
        url,
        lastModified: currentDate,
        changeFrequency: "monthly" as const,
        priority: 0.85,
      })),
    ),

    // Auth pages (lower priority as they're functional pages)
    {
      url: `${baseUrl}/auth/signin`,
      lastModified: currentDate,
      changeFrequency: "monthly" as const,
      priority: 0.3,
    },
    {
      url: `${baseUrl}/auth/signup`,
      lastModified: currentDate,
      changeFrequency: "monthly" as const,
      priority: 0.3,
    },
    // About pages for all locales
    {
      url: `${baseUrl}/about`,
      lastModified: currentDate,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    },
    ...locales.map((locale) => ({
      url: `${baseUrl}/${locale}/about`,
      lastModified: currentDate,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    // Tools pages for all locales
    {
      url: `${baseUrl}/tools`,
      lastModified: currentDate,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    },

    // Legal pages
    {
      url: `${baseUrl}/legal/privacy`,
      lastModified: currentDate,
      changeFrequency: "yearly" as const,
      priority: 0.2,
    },
    {
      url: `${baseUrl}/legal/terms`,
      lastModified: currentDate,
      changeFrequency: "yearly" as const,
      priority: 0.2,
    },
    // Legal pages for all locales
    ...locales.flatMap((locale) => [
      {
        url: `${baseUrl}/${locale}/legal/privacy`,
        lastModified: currentDate,
        changeFrequency: "yearly" as const,
        priority: 0.2,
      },
      {
        url: `${baseUrl}/${locale}/legal/terms`,
        lastModified: currentDate,
        changeFrequency: "yearly" as const,
        priority: 0.2,
      },
    ]),
  ];

  // Program pages are members-only today (dropped by the last filter): no database query for them on every request
  const programsData = isMembersOnlyPath("/programs") ? [] : await getSitemapData();

  // Generate dynamic routes
  const dynamicRoutes: MetadataRoute.Sitemap = [];

  // Add programs index pages for each locale
  locales.forEach((locale) => {
    dynamicRoutes.push({
      url: `${baseUrl}/${locale}/programs`,
      lastModified: new Date().toISOString(),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    });
  });

  // Add program detail pages and their sessions
  programsData.forEach((program) => {
    // Program detail pages for each locale
    const programSlugs = {
      fr: program.slug,
      en: program.slugEn,
      es: program.slugEs,
      pt: program.slugPt,
      ru: program.slugRu,
      "zh-CN": program.slugZhCn,
    };

    Object.entries(programSlugs).forEach(([locale, slug]) => {
      if (slug) {
        // Program detail page
        dynamicRoutes.push({
          url: `${baseUrl}/${locale}/programs/${slug}`,
          lastModified: program.updatedAt.toISOString(),
          changeFrequency: "weekly" as const,
          priority: 0.9,
        });

        // Program weeks and sessions
        program.weeks.forEach((week) => {
          week.sessions.forEach((session) => {
            const sessionSlugs = {
              fr: session.slug,
              en: session.slugEn,
              es: session.slugEs,
              pt: session.slugPt,
              ru: session.slugRu,
              "zh-CN": session.slugZhCn,
            };

            const sessionSlug = sessionSlugs[locale as keyof typeof sessionSlugs];
            if (sessionSlug) {
              dynamicRoutes.push({
                url: `${baseUrl}/${locale}/programs/${slug}/session/${sessionSlug}`,
                // lastModified: session.updatedAt.toISOString(),
                lastModified: new Date().toISOString(), // TODO: add this back in when we have a way to update the sitemap
                changeFrequency: "monthly" as const,
                priority: 0.7,
              });
            }
          });
        });
      }
    });
  });

  // Combine static and dynamic routes, without the members-only pages (a visitor, and a search engine, is sent to sign-up)
  return [...staticRoutes, ...dynamicRoutes].filter(({ url }) => !isMembersOnlyPath(new URL(url).pathname));
}
