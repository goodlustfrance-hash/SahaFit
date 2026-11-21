import { headers } from "next/headers";
import { ChevronRight } from "lucide-react";
import { getCurrentLocale } from "locales/server";

import { APP_LEGAL_PATHS } from "../model/guest-home";
import { appHomeTexts } from "../i18n/app-home-texts";

import { storeAppFromUserAgent } from "@/shared/lib/native/store-app";
import { SiteConfig } from "@/shared/config/site-config";
import { Link } from "@/components/ui/link";

const row =
  "flex min-h-12 items-center justify-between gap-3 px-4 py-3 text-base font-semibold text-slate-800 !no-underline hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800/60";

/**
 * The legal pages on the profile page, in the store apps only (their user agent, read on the server): the website's
 * footer, which links them for a browser, is hidden there (Footer.tsx). Nothing for a browser. The account deletion
 * is right below on the same page (DeleteAccountCard).
 */
export async function AppLegalLinks() {
  const [locale, requestHeaders] = await Promise.all([getCurrentLocale(), headers()]);
  if (storeAppFromUserAgent(requestHeaders.get("user-agent")) === null) return null;
  const texts = appHomeTexts(locale);
  const links = [
    { name: texts.terms, href: `/${locale}${APP_LEGAL_PATHS.terms}` },
    { name: texts.privacy, href: `/${locale}${APP_LEGAL_PATHS.privacy}` },
    { name: texts.sales, href: `/${locale}${APP_LEGAL_PATHS.sales}` },
    { name: texts.about, href: `/${locale}${APP_LEGAL_PATHS.about}` },
  ];

  return (
    <section aria-labelledby="app-legal" className="mt-8 scroll-mt-24">
      <h2 className="text-xl font-black text-slate-900 dark:text-white" id="app-legal">
        {texts.legal_title}
      </h2>
      <ul className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 dark:divide-slate-700 dark:border-slate-700">
        {links.map((link) => (
          <li key={link.href}>
            <Link className={row} href={link.href}>
              {link.name}
              <ChevronRight aria-hidden className="h-5 w-5 flex-none text-slate-400 rtl:rotate-180" />
            </Link>
          </li>
        ))}
        <li>
          <a className={row} href={`mailto:${SiteConfig.email.contact}`}>
            {texts.contact}
            <ChevronRight aria-hidden className="h-5 w-5 flex-none text-slate-400 rtl:rotate-180" />
          </a>
        </li>
      </ul>
      <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
        © {new Date().getFullYear()} {SiteConfig.company.name}
      </p>
    </section>
  );
}
