import { headers } from "next/headers";
import { getI18n } from "locales/server";
import { getSessionCookie } from "better-auth/cookies";

import type { Metadata } from "next";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { storeAppFromUserAgent } from "@/shared/lib/native/store-app";
import { LandingUsage } from "@/features/usage/ui/landing-usage";
import { HomePage } from "@/features/home/ui/home-page";
import { DiscoverPage } from "@/features/discover/ui/discover-page";
import { discoverMetadata } from "@/features/discover/lib/discover-metadata";
import { AppGuestHome } from "@/features/app-home/ui/app-guest-home";
import { guestHomeFor } from "@/features/app-home/model/guest-home";

/**
 * The home page: visitors get the presentation of SahaFit (the /decouvrir page) in a browser and the apps' own guest
 * home in the store apps (guestHomeFor), members their dashboard. Only the presence of the session cookie is read (no
 * database call); an expired session shows the dashboard, whose client part then signs the browser out.
 */
async function isMember(): Promise<boolean> {
  // A plain Headers: better-auth does not read Next's read-only headers object
  return Boolean(getSessionCookie(new Headers(await headers())));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!(await isMember())) return discoverMetadata(locale);
  const t = await getI18n();
  return pageMetadata({ locale, path: "", title: t("home.meta_title"), description: t("home.meta_description") });
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  // Visitors: the counters (visit, source carried to the sign-up) read the address in the browser only, and the links to
  // the Android download and the iPhone page are for a browser only, never in the store apps' HTML
  if (!(await isMember())) {
    const userAgent = (await headers()).get("user-agent");
    // The store apps open on a screen of their own, not on the website's presentation (the iPhone app from the build
    // sent to Apple's review); its sign-up links carry the visit's source like the presentation's
    if (guestHomeFor(userAgent) === "app") {
      return (
        <LandingUsage>
          <AppGuestHome locale={locale} />
        </LandingUsage>
      );
    }
    const platformLinks = storeAppFromUserAgent(userAgent) === null;
    return (
      <LandingUsage>
        <DiscoverPage platformLinks={platformLinks} />
      </LandingUsage>
    );
  }
  return <HomePage locale={locale} />;
}
