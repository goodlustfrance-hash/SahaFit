import { NextResponse } from "next/server";

import { getLatestAndroidRelease } from "@/features/android-app/server/latest-release.server";

export const dynamic = "force-dynamic";

/**
 * GET /api/android/latest — the Android app published on saha-fit.com (version, minimum version, APK address, hashes),
 * public by design: the app's update check reads it at launch, at most every 6 hours. 404 while nothing is published.
 * The CDN keeps the answer 5 minutes, like the server's own cache of the file. 503 when the store cannot be read this
 * time: never cached, and the app keeps the release it stored (a forced update stays forced).
 */
export async function GET() {
  const read = await getLatestAndroidRelease();
  if (read.status === "unavailable") {
    return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }
  if (read.status === "none") {
    return NextResponse.json({ error: "not_published" }, { status: 404, headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } });
  }
  return NextResponse.json(read.release, { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } });
}
