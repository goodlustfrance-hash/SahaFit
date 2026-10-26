import { describe, expect, it } from "vitest";
import { locales } from "locales/types";

import { getServerUrl } from "./server-url";
import { languageAlternates, pageMetadata } from "./page-metadata";

describe("page alternates", () => {
  it("gives x-default to the French page, never to the address without a locale", () => {
    const base = getServerUrl();
    expect(languageAlternates("/tools/bmi-calculator")["x-default"]).toBe(`${base}/fr/tools/bmi-calculator`);
    expect(languageAlternates("")["x-default"]).toBe(`${base}/fr`);
    for (const path of ["", "/seance", "/legal/privacy", "/tools/one-rep-max"]) {
      for (const url of Object.values(languageAlternates(path))) {
        expect({ url, localized: locales.some((locale) => url === `${base}/${locale}${path}`) }).toEqual({ url, localized: true });
      }
    }
  });

  it("lists the 7 languages and x-default", () => {
    expect(Object.keys(languageAlternates("/hiit")).sort()).toEqual(["ar", "en-US", "es-ES", "fr-FR", "pt-PT", "ru-RU", "x-default", "zh-CN"]);
  });

  it("gives each page its own address in its language as canonical", () => {
    const base = getServerUrl();
    for (const locale of locales) {
      const metadata = pageMetadata({ locale, path: "/legal/privacy", title: "Privacy", description: "Privacy policy" });
      expect(metadata.alternates?.canonical).toBe(`${base}/${locale}/legal/privacy`);
      expect(metadata.openGraph?.url).toBe(`${base}/${locale}/legal/privacy`);
      expect(metadata.alternates?.languages).toEqual(languageAlternates("/legal/privacy"));
    }
  });
});
