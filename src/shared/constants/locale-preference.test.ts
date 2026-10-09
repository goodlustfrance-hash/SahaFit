import { describe, expect, it } from "vitest";

import { DEFAULT_LOCALE, localeFromAcceptLanguage, preferredLocale, storeAppLocale } from "./locale-preference";

describe("preferredLocale", () => {
  it("is French when the visitor chose nothing", () => {
    expect(DEFAULT_LOCALE).toBe("fr");
    expect(preferredLocale(undefined)).toBe("fr");
    expect(preferredLocale(null)).toBe("fr");
    expect(preferredLocale("")).toBe("fr");
  });

  it("keeps a language picked in the selector", () => {
    expect(preferredLocale("en")).toBe("en");
    expect(preferredLocale("zh-CN")).toBe("zh-CN");
    expect(preferredLocale("ar")).toBe("ar");
  });

  it("ignores a value that is not one of the app's languages", () => {
    expect(preferredLocale("de")).toBe("fr");
    expect(preferredLocale("zh-cn")).toBe("fr");
  });
});

describe("localeFromAcceptLanguage", () => {
  it("takes the first of the app's languages, whatever the region", () => {
    expect(localeFromAcceptLanguage("en-US,en;q=0.9")).toBe("en");
    expect(localeFromAcceptLanguage("fr-CA")).toBe("fr");
    expect(localeFromAcceptLanguage("es-419,es;q=0.9")).toBe("es");
    expect(localeFromAcceptLanguage("pt-BR")).toBe("pt");
    expect(localeFromAcceptLanguage("pt-PT,pt;q=0.9")).toBe("pt");
    expect(localeFromAcceptLanguage("ru-RU")).toBe("ru");
    expect(localeFromAcceptLanguage("ar-SA,ar;q=0.9")).toBe("ar");
    expect(localeFromAcceptLanguage("EN_gb")).toBe("en");
  });

  it("maps Simplified Chinese to zh-CN, and skips Traditional Chinese that has no translation", () => {
    expect(localeFromAcceptLanguage("zh-Hans-CN")).toBe("zh-CN");
    expect(localeFromAcceptLanguage("zh-CN,zh;q=0.9")).toBe("zh-CN");
    expect(localeFromAcceptLanguage("zh")).toBe("zh-CN");
    expect(localeFromAcceptLanguage("zh-SG")).toBe("zh-CN");
    expect(localeFromAcceptLanguage("zh-Hans-TW")).toBe("zh-CN");
    expect(localeFromAcceptLanguage("zh-Hant-TW")).toBeNull();
    expect(localeFromAcceptLanguage("zh-TW")).toBeNull();
    expect(localeFromAcceptLanguage("zh-HK,en;q=0.8")).toBe("en");
  });

  it("skips languages the app does not speak and follows the visitor's weights", () => {
    expect(localeFromAcceptLanguage("de-DE,de;q=0.9,es;q=0.8,en;q=0.7")).toBe("es");
    expect(localeFromAcceptLanguage("fr;q=0.5,en;q=0.9")).toBe("en");
    expect(localeFromAcceptLanguage("ru;q=0.8, ar;q=0.8")).toBe("ru");
    expect(localeFromAcceptLanguage("en;q=0,es")).toBe("es");
  });

  it("finds nothing in an empty, unknown or malformed header", () => {
    expect(localeFromAcceptLanguage(undefined)).toBeNull();
    expect(localeFromAcceptLanguage(null)).toBeNull();
    expect(localeFromAcceptLanguage("")).toBeNull();
    expect(localeFromAcceptLanguage("*")).toBeNull();
    expect(localeFromAcceptLanguage("de-DE,it;q=0.9")).toBeNull();
    expect(localeFromAcceptLanguage("en;q=abc, ;q=1,,")).toBeNull();
  });
});

describe("storeAppLocale", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
  const pixel = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36";

  it("is the phone's language in the store apps", () => {
    expect(storeAppLocale(`${iphone} SahaFitApp/ios`, "en-US,en;q=0.9")).toBe("en");
    expect(storeAppLocale(`${pixel} SahaFitApp/android SahaFitPush/fcm`, "pt-BR,pt;q=0.9")).toBe("pt");
  });

  it("is nothing on the website, whatever the browser's language", () => {
    expect(storeAppLocale(iphone, "en-US,en;q=0.9")).toBeNull();
    expect(storeAppLocale(pixel, "es-ES")).toBeNull();
    expect(storeAppLocale(null, "en")).toBeNull();
  });

  it("is nothing in the app when the phone speaks none of the app's languages", () => {
    expect(storeAppLocale(`${iphone} SahaFitApp/ios`, "de-DE")).toBeNull();
    expect(storeAppLocale(`${iphone} SahaFitApp/ios`, null)).toBeNull();
  });
});
