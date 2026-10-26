import { NextResponse, type NextRequest } from "next/server";

import { SlidingWindowLimiter } from "@/features/fridge/server/fridge-rate-limit";
import { clientAddress } from "@/features/auth/server/signup-limit";
import { startCookie } from "@/features/auth/server/app-google-handoff.server";
import { auth } from "@/features/auth/lib/better-auth";
import { APP_GOOGLE_DONE_PATH, isHandoffToken } from "@/features/auth/lib/app-google-handoff";

export const dynamic = "force-dynamic";

/** Google's sign-in page, the only address this route sends the tab to. */
const GOOGLE_SIGN_IN_ORIGIN = "https://accounts.google.com";

/**
 * Sign-ins started per connection: better-auth's own limit on its sign-in endpoints (3 in 10 seconds), which a call
 * through auth.api does not go through. Each start writes a row in the database.
 */
const startsPerConnection = new SlidingWindowLimiter(3, 10_000);

function isGoogleSignInPage(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    return new URL(url).origin === GOOGLE_SIGN_IN_ORIGIN;
  } catch {
    return false;
  }
}

/**
 * GET /api/app/google/start?challenge=… — first step of the store app's Google sign-in (see app-google-handoff.ts),
 * opened by the app in the Chrome tab (Safari on iOS). better-auth 1.6 keeps the sign-in's state in a cookie that its
 * callback after Google must find: started from the app's WebView, that cookie stayed there, the tab never sent it and
 * every sign-in failed (state_mismatch). Started here, the cookie is set in the tab, which goes on to Google. A cookie
 * of the app's own goes with it (startCookie): done requires it, with the same challenge.
 *
 * The address takes nothing but the app's challenge: always Google, always back to /api/app/google/done with that
 * challenge (or with ?error= there), never another site. A failure opens the app again with an error (done), so the
 * member is not left in the tab.
 */
export async function GET(request: NextRequest) {
  const challenge = request.nextUrl.searchParams.get("challenge");
  if (!isHandoffToken(challenge)) return new Response("Bad Request", { status: 400, headers: { "Cache-Control": "no-store" } });

  const fail = (reason: string) => {
    const response = NextResponse.redirect(new URL(`${APP_GOOGLE_DONE_PATH}?error=${reason}`, request.url), 302);
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
  if (!startsPerConnection.take(clientAddress(request.headers))) return fail("too_many_requests");

  const started = await auth.api
    .signInSocial({
      body: {
        provider: "google",
        callbackURL: `${APP_GOOGLE_DONE_PATH}?challenge=${challenge}`,
        errorCallbackURL: APP_GOOGLE_DONE_PATH,
        disableRedirect: true,
      },
      headers: request.headers,
      returnHeaders: true,
    })
    .catch((error: unknown) => {
      console.error("App Google sign-in could not start:", error);
      return null;
    });
  const url = started?.response.url;
  if (!started || !isGoogleSignInPage(url)) return fail("google");

  // This tab started the sign-in of this challenge: done hands a session over only where this cookie came back
  const response = NextResponse.redirect(url, 302);
  const mark = startCookie(challenge, request.nextUrl.protocol === "https:");
  response.cookies.set(mark.name, mark.value, mark.options);
  // The state cookie (and any other cookie better-auth set) goes with the redirect, into the tab's cookies. Appended
  // after response.cookies.set, which rewrites the Set-Cookie headers from its own list
  for (const cookie of started.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
