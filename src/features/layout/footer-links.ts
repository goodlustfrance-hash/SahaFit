import { storeAppFromUserAgent } from "@/shared/lib/native/store-app";
import { paths } from "@/shared/constants/paths";
import { iphonePageTexts } from "@/features/iphone-web/i18n/iphone-page-texts";
import { androidPageTexts } from "@/features/android-app/i18n/android-page-texts";

export interface FooterLink {
  name: string;
  href: string;
  /** Left out on a phone, where the footer is narrow. */
  hideOnMobile?: boolean;
}

interface FooterTexts {
  about: string;
  terms: string;
  privacy: string;
}

/** The pages every footer links to, the store apps included. */
export function footerLinks(texts: FooterTexts): FooterLink[] {
  return [
    { name: texts.about, href: "/about" },
    { name: texts.terms, href: paths.terms },
    { name: texts.privacy, href: paths.privacy, hideOnMobile: true },
  ];
}

/**
 * The website's own pages for each phone, the Android download and SahaFit in Safari on an iPhone: for a browser only.
 * None for the store apps, known by their user agent, so neither app receives them in its HTML (the iPhone app above
 * all, Apple guidelines 2.3.10 and 3.1.1; the Android app has its own update screen). Named with their pages' own
 * texts, which stay out of the site's locale files.
 */
export function platformFooterLinks(locale: string, userAgent: string | null | undefined): FooterLink[] {
  if (storeAppFromUserAgent(userAgent) !== null) return [];
  return [
    { name: androidPageTexts(locale).eyebrow, href: paths.androidApp },
    { name: iphonePageTexts(locale).eyebrow, href: paths.iphone },
  ];
}
