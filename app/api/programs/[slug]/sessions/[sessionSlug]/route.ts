import { NextRequest, NextResponse } from "next/server";

import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { getSessionBySlug } from "@/features/programs/actions/get-session-by-slug.action";

/** A program session for the app, members only like the program pages (starting it checks Premium). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string; sessionSlug: string }> }) {
  try {
    const user = (await getMobileCompatibleSession(request))?.user;
    if (!user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const locale = searchParams.get("locale") || "fr";

    const { slug, sessionSlug } = await params;
    const sessionDetail = await getSessionBySlug(slug, sessionSlug, locale as any);

    if (!sessionDetail) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    return NextResponse.json(sessionDetail);
  } catch (error) {
    console.error("Error fetching session:", error);
    return NextResponse.json({ error: "Failed to fetch session" }, { status: 500 });
  }
}
