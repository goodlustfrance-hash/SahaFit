import { NextResponse, type NextRequest } from "next/server";

import { readJsonBody } from "@/features/running/server/read-json-body";
import { consumeHandoff, isOwnPagePost, isSessionCookie } from "@/features/auth/server/app-google-handoff.server";
import { TRUSTED_ORIGINS } from "@/features/auth/lib/better-auth";
import { isHandoffToken } from "@/features/auth/lib/app-google-handoff";

export const dynamic = "force-dynamic";

/** {"token":"…","verifier":"…"}: two tokens of 43 characters */
const MAX_BODY_BYTES = 1024;

const refused = (status: number, error: string) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * GET /api/app/google/exchange — the address of the app's earlier versions of the page (a link that set the session
 * cookies). It sets nothing any more: a link sent by someone else would sign the browser that opens it in to that
 * person's account. An old link, or a sign-in going on while the site is updated, ends on the sign-in page.
 */
export function GET(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/auth/signin?error=google_app", request.url));
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/**
 * POST /api/app/google/exchange {token, verifier} — last step of the store app's Google sign-in (see
 * app-google-handoff.ts), sent by the app's page in its WebView (finishAppGoogleSignIn): the session made in the Chrome
 * tab becomes the app's session, then the page goes on to the page the member was going to. A used, expired or forged
 * token sets nothing.
 *
 * Only a JSON POST from a page of the site itself (isOwnPagePost): another site can send a form (urlencoded, multipart,
 * text/plain) without asking, but never with the site's own Origin, and its fetch of JSON needs a CORS preflight, which
 * Next answers without any Access-Control-Allow-* header (the browser stops there).
 */
export async function POST(request: NextRequest) {
  if (!isOwnPagePost(request.headers, TRUSTED_ORIGINS)) return refused(403, "FORBIDDEN");
  const body = await readJsonBody(request, { maxBytes: MAX_BODY_BYTES, maxDecodedBytes: MAX_BODY_BYTES });
  if (!body.ok) return refused(body.status, body.error);
  const { token, verifier } = (typeof body.value === "object" && body.value !== null ? body.value : {}) as { token?: unknown; verifier?: unknown };
  if (!isHandoffToken(token) || !isHandoffToken(verifier)) return refused(400, "INVALID_INPUT");

  const handoff = await consumeHandoff(token, verifier);
  if (!handoff) return refused(400, "INVALID_HANDOFF");

  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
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
  return response;
}
