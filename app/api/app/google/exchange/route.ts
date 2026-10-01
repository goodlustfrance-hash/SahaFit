import { NextResponse, type NextRequest } from "next/server";

import { consumeHandoff } from "@/features/auth/server/app-google-handoff.server";
import { safeNextPath } from "@/features/auth/lib/app-google-handoff";

export const dynamic = "force-dynamic";

/**
 * GET /api/app/google/exchange?token=…&verifier=…&next=/fr/… — last step of the store app's Google sign-in (see
 * app-google-handoff.ts), opened in the app's WebView: the session made in the Chrome tab becomes the app's session,
 * then the member lands on the page they were going to. A used, expired or forged token goes back to the sign-in page.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const handoff = await consumeHandoff(params.get("token") ?? "", params.get("verifier") ?? "");
  if (!handoff) return NextResponse.redirect(new URL("/auth/signin?error=google_app", request.url));

  const response = NextResponse.redirect(new URL(safeNextPath(params.get("next")), request.url));
  const secure = request.nextUrl.protocol === "https:";
  for (const cookie of handoff.cookies) {
    response.cookies.set(cookie.name, cookie.value, {
      httpOnly: true,
      secure: secure || cookie.name.startsWith("__Secure-"),
      sameSite: "lax",
      path: "/",
      expires: handoff.sessionExpiresAt,
    });
  }
  response.headers.set("Cache-Control", "no-store");
  return response;
}
