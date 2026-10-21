import { headers } from "next/headers";
import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { AiCoachChat } from "@/features/ai-coach/ui/ai-coach-chat";
import { countryFromHeader } from "@/features/ai-coach/model/crisis-lines";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  return { title: t("ai_coach.meta_title"), description: t("ai_coach.meta_description"), robots: { index: false } };
}

/**
 * The member's chat with the SahaFit AI coach (members only, see proxy.ts). Everything happens in the browser, except
 * the country of the request (Vercel's geolocation), read here for the emergency numbers and never stored.
 */
export default async function AiCoachPage() {
  const country = countryFromHeader((await headers()).get("x-vercel-ip-country"));
  return (
    <main className="mx-auto flex w-full min-w-0 max-w-2xl flex-1 flex-col px-3 pt-3 sm:px-6">
      <AiCoachChat country={country} />
    </main>
  );
}
