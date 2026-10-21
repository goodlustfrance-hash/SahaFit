import { Metadata } from "next";

import { LandingUsage } from "@/features/usage/ui/landing-usage";
import { DiscoverPage } from "@/features/discover/ui/discover-page";
import { discoverMetadata } from "@/features/discover/lib/discover-metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return discoverMetadata(locale);
}

/** saha-fit.com/decouvrir: the presentation page, also the visitors' home page (kept for the links already sent). */
export default function DiscoverRoute() {
  return (
    <LandingUsage>
      <DiscoverPage />
    </LandingUsage>
  );
}
