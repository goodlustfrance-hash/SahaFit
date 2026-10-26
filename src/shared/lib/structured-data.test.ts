import { describe, expect, it } from "vitest";
import { locales } from "locales/types";

import { staticPageExists } from "./test-utils/app-routes";
import { generateStructuredData, relatedCalculatorUrls } from "./structured-data";
import { getServerUrl } from "./server-url";

import type { CalculatorPage } from "@/shared/constants/calculator-pages";

import { CALCULATOR_PAGES } from "@/shared/constants/calculator-pages";
import { isMembersOnlyPath } from "@/shared/constants/access";

const ALL_CALCULATORS = Object.keys(CALCULATOR_PAGES) as CalculatorPage[];

/** Every string of the JSON-LD that is an address of the site. */
function siteUrls(data: unknown, base: string): string[] {
  if (typeof data === "string") return data.startsWith(base) ? [data] : [];
  if (Array.isArray(data)) return data.flatMap((item) => siteUrls(item, base));
  if (data && typeof data === "object") return Object.values(data).flatMap((value) => siteUrls(value, base));
  return [];
}

/** The keys used anywhere in the JSON-LD. */
function keys(data: unknown): string[] {
  if (Array.isArray(data)) return data.flatMap(keys);
  if (data && typeof data === "object") return Object.entries(data).flatMap(([key, value]) => [key, ...keys(value)]);
  return [];
}

function calculatorData(locale: string) {
  return generateStructuredData({
    type: "Calculator",
    locale,
    title: "Calculator",
    url: `${getServerUrl()}/${locale}/tools/bmi-calculator`,
    calculatorData: { calculatorType: "bmi", inputFields: ["weight"], outputFields: ["BMI"], relatedCalculators: ALL_CALCULATORS },
  }) as { mainEntityOfPage: { "@id": string; relatedLink: string[] } };
}

describe("calculator structured data", () => {
  it("links only to existing calculator pages open to visitors, in the page's language", () => {
    const base = getServerUrl();
    for (const locale of locales) {
      const links = calculatorData(locale).mainEntityOfPage.relatedLink;
      expect(links).toEqual(relatedCalculatorUrls(locale, ALL_CALCULATORS));
      expect(links).toHaveLength(ALL_CALCULATORS.length);
      for (const link of links) {
        expect(link.startsWith(`${base}/${locale}/tools/`)).toBe(true);
        const pagePath = link.slice(`${base}/${locale}`.length);
        expect({ link, exists: staticPageExists(pagePath), membersOnly: isMembersOnlyPath(pagePath) }).toEqual({
          link,
          exists: true,
          membersOnly: false,
        });
      }
    }
  });

  it("gives every page address with its locale, and no sameAs", () => {
    const base = getServerUrl();
    for (const locale of locales) {
      const data = calculatorData(locale);
      // Images and the logo are files; the organisation's address is the bare domain
      const pages = siteUrls(data, base).filter((url) => url !== base && !/\.(png|jpe?g|webp)$/.test(url));
      expect(pages.length).toBeGreaterThan(ALL_CALCULATORS.length);
      for (const url of pages) expect({ url, localized: url.startsWith(`${base}/${locale}/`) }).toEqual({ url, localized: true });
      expect(keys(data)).not.toContain("sameAs");
    }
  });

  it("keeps the calculator and the page that shows it apart", () => {
    const data = calculatorData("fr") as unknown as { "@id": string; url: string; mainEntityOfPage: { "@id": string } };
    expect(data.mainEntityOfPage["@id"]).toBe(data.url);
    expect(data["@id"]).not.toBe(data.mainEntityOfPage["@id"]);
  });

  it("has no related links without related calculators", () => {
    const data = generateStructuredData({
      type: "Calculator",
      locale: "en",
      url: `${getServerUrl()}/en/tools/one-rep-max`,
      calculatorData: { calculatorType: "one-rep-max", inputFields: [], outputFields: [] },
    }) as { mainEntityOfPage: object };
    expect(data.mainEntityOfPage).not.toHaveProperty("relatedLink");
  });

  it("does not call the website the same as itself", () => {
    expect(keys(generateStructuredData({ type: "WebSite", locale: "fr" }))).not.toContain("sameAs");
  });
});
