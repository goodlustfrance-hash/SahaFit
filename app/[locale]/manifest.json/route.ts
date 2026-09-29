import { NextRequest } from "next/server";

import { webManifest } from "./web-manifest";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return new Response(JSON.stringify(webManifest(locale), null, 2), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      // Browsers check the manifest of an installed app now and then: a change reaches them within the hour
      "Cache-Control": "public, max-age=3600",
    },
  });
}
