import { NextResponse, type NextRequest } from "next/server";

import { consumeHandoff, isSessionCookie } from "@/features/auth/server/app-google-handoff.server";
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
  const attributes = (name: string) => ({ httpOnly: true, secure: secure || name.startsWith("__Secure-"), sameSite: "lax" as const, path: "/" });
  for (const cookie of handoff.cookies) {
    response.cookies.set(cookie.name, cookie.value, { ...attributes(cookie.name), expires: handoff.sessionExpiresAt });
  }
  // An older session cache of the app that the new cookies do not replace (cut into another number of pieces) would be
  // read before them: it is removed
  const handed = new Set(handoff.cookies.map((cookie) => cookie.name));
  for (const { name } of request.cookies.getAll()) {
    if (isSessionCookie(name) && !handed.has(name)) response.cookies.set(name, "", { ...attributes(name), maxAge: 0 });
  }
  response.headers.set("Cache-Control", "no-store");
  return response;
}
