import { describe, expect, it } from "vitest";

import { footerLinks, platformFooterLinks } from "./footer-links";

const SAFARI_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const LOCALES = ["fr", "en", "es", "pt", "ru", "zh-CN", "ar"];

describe("footer links", () => {
  it("links the Terms for everyone, store apps included", () => {
    const links = footerLinks({ about: "À propos", terms: "Conditions d'utilisation", privacy: "Confidentialité" });
    expect(links.map((link) => link.href)).toEqual(["/about", "/legal/terms", "/legal/privacy"]);
    expect(links.find((link) => link.href === "/legal/terms")?.hideOnMobile).toBeUndefined();
  });

  it("links the Android download and the iPhone page for a browser, in its language", () => {
    for (const userAgent of [SAFARI_IPHONE, CHROME_ANDROID, DESKTOP, null]) {
      expect(platformFooterLinks("fr", userAgent).map((link) => link.href)).toEqual(["/android", "/iphone"]);
    }
    for (const locale of LOCALES) {
      const [android, iphone] = platformFooterLinks(locale, DESKTOP);
      expect({ locale, android: android.name }).toEqual({ locale, android: expect.stringContaining("Android") });
      expect({ locale, iphone: iphone.name }).toEqual({ locale, iphone: expect.stringContaining("iPhone") });
    }
  });

  it("gives neither store app a link to them: nothing about another platform in the iPhone app's HTML", () => {
    const iphoneApps = [`${SAFARI_IPHONE} SahaFitApp/ios SahaFitBuild/7`, `${SAFARI_IPHONE} SahaFitApp/ios`];
    const apps = [...iphoneApps, `${CHROME_ANDROID} SahaFitApp/android`];
    for (const app of apps) {
      for (const locale of LOCALES) expect(platformFooterLinks(locale, app)).toEqual([]);
    }
  });
});
