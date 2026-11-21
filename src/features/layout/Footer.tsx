import { headers } from "next/headers";
import { Mail } from "lucide-react";
import { getCurrentLocale, getI18n } from "locales/server";

import { WebOnly } from "./web-only";
import { footerLinks, platformFooterLinks, type FooterLink } from "./footer-links";

import { cn } from "@/shared/lib/utils";
import { storeAppFromUserAgent } from "@/shared/lib/native/store-app";
import { SiteConfig } from "@/shared/config/site-config";
import { WorkoutSessionTimer } from "@/features/workout-session/ui/workout-session-timer";
import { Link } from "@/components/ui/link";

const SOCIAL_LINKS = [
  {
    href: `mailto:${SiteConfig.email.contact}`,
    icon: Mail,
    label: "Email",
  },
];

function FooterLinkItem({ name, href, hideOnMobile }: FooterLink) {
  return (
    <Link
      className={cn("hover:underline hover:text-amber-500 dark:hover:text-amber-400 text-xs sm:text-sm", hideOnMobile && "hidden sm:block")}
      href={href}
      size="sm"
      variant="footer"
    >
      {name}
    </Link>
  );
}

/**
 * The footer of every page: About, the Terms and the privacy policy for everyone, and for a browser only the links to
 * /android and /iphone (footer-links.ts), left out on the server for the store apps' user agent, WebOnly being the
 * second guard in the page. Reading the user agent changes nothing to how the pages are rendered: they already are for
 * each request, getI18n reading the language from the request.
 *
 * The store apps (their user agent) get no footer at all, a website's furniture on every screen of an app: only the
 * bar of the workout in progress, which lives here, stays. Their legal pages are linked from the guest home
 * (app-guest-home.tsx) and the profile page (app-legal-links.tsx).
 */
export const Footer = async () => {
  const [t, locale, requestHeaders] = await Promise.all([getI18n(), getCurrentLocale(), headers()]);
  const navigation = footerLinks({ about: t("commons.about"), terms: t("commons.terms"), privacy: t("commons.privacy") });
  const userAgent = requestHeaders.get("user-agent");
  if (storeAppFromUserAgent(userAgent) !== null) return <WorkoutSessionTimer />;
  const platformLinks = platformFooterLinks(locale, userAgent);

  return (
    <footer className="relative border-t border-base-300 dark:border-gray-800 bg-base-100 dark:bg-black px-2 sm:px-6 py-2 rounded-b-lg lg:rounded-none">
      <WorkoutSessionTimer />
      <div className="flex sm:flex-row justify-between items-center gap-4">
        {/* Social Icons */}
        <div className="flex gap-0 sm:gap-2">
          {SOCIAL_LINKS.map(({ href, icon: Icon, label }) => (
            <a
              aria-label={label}
              className="btn btn-ghost btn-sm btn-circle text-gray-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-gray-800"
              href={href}
              key={label}
              rel="noopener noreferrer"
              target="_blank"
            >
              <Icon className="h-5 w-5" />
            </a>
          ))}
        </div>

        {/* Navigation Links, on two lines on a narrow phone */}
        <div className="flex min-w-0 flex-wrap justify-end gap-x-3 gap-y-1 text-center text-gray-700 dark:text-gray-300">
          {navigation.map((link) => (
            <FooterLinkItem key={link.href} {...link} />
          ))}
          {platformLinks.length > 0 && (
            <WebOnly>
              {platformLinks.map((link) => (
                <FooterLinkItem key={link.href} {...link} />
              ))}
            </WebOnly>
          )}
        </div>
      </div>
      <p className="mt-1 pb-1 text-center text-[11px] text-gray-500 dark:text-gray-400 sm:text-xs">
        © {new Date().getFullYear()} {SiteConfig.company.name} · {SiteConfig.domain}
      </p>
    </footer>
  );
};
