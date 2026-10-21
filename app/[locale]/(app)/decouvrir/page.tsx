import { headers } from "next/headers";
import { Metadata } from "next";

import { storeAppFromUserAgent } from "@/shared/lib/native/store-app";
import { LandingUsage } from "@/features/usage/ui/landing-usage";
import { DiscoverPage } from "@/features/discover/ui/discover-page";
import { discoverMetadata } from "@/features/discover/lib/discover-metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return discoverMetadata(locale);
}

/**
 * saha-fit.com/decouvrir: the presentation page, also the visitors' home page (kept for the links already sent). Read
 * for each request: a browser gets the links to the Android download and the iPhone page, the store apps a neutral
 * answer (nothing about another platform in the iPhone app's HTML).
 */
export default async function DiscoverRoute() {
  const inApp = storeAppFromUserAgent((await headers()).get("user-agent")) !== null;
  return (
    <LandingUsage>
      <DiscoverPage platformLinks={!inApp} />
    </LandingUsage>
  );
}
