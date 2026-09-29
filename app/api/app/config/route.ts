import { NextResponse } from "next/server";

import { storeApiKey } from "@/features/billing/server/store.server";
import { env } from "@/env";

export const dynamic = "force-dynamic";

/**
 * GET /api/app/config — public settings the store app needs from its pages: the RevenueCat SDK keys of the apps (public
 * by design) and the Google "Web application" client id that native Google sign-in uses as the audience of its ID
 * token (the same as the website's sign-in).
 */
export function GET() {
  return NextResponse.json(
    {
      revenueCat: { android: storeApiKey("android"), ios: storeApiKey("ios") },
      googleWebClientId: env.GOOGLE_CLIENT_ID,
    },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}
