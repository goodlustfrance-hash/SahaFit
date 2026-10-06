import { toNextJsHandler } from "better-auth/next-js";

import { SlidingWindowLimiter } from "@/features/fridge/server/fridge-rate-limit";
import { clientAddress } from "@/features/auth/server/signup-limit";
import { auth, TRUSTED_ORIGINS } from "@/features/auth/lib/better-auth";
import { authPathOf, EMAIL_SENDING_PATHS, isClosedAuthPath } from "@/features/auth/lib/auth-paths";
import { isRelativeAuthCallback } from "@/features/auth/lib/app-google-handoff";

const handler = toNextJsHandler(auth);

const notFound = () => new Response("Not Found", { status: 404 });

/**
 * A callbackURL better-auth may redirect to from a link (e-mail confirmation, password reset): a path of the site, the
 * app's scheme, or exactly one of the site's origins. better-auth 1.2.9 checks these with "starts with", so that
 * "https://saha-fit.com.evil.example" or "https://saha-fit.com@evil.example" would pass.
 */
function isSafeCallback(callbackURL: string): boolean {
  if (isRelativeAuthCallback(callbackURL) || callbackURL.startsWith("sahafit://")) return true;
  try {
    const url = new URL(callbackURL);
    return (url.protocol === "https:" || url.protocol === "http:") && TRUSTED_ORIGINS.includes(url.origin);
  } catch {
    return false;
  }
}

/** E-mails sent by better-auth to the address given (confirmation, reset), per connection and per address in an hour. */
const emailsPerConnection = new SlidingWindowLimiter(10);
const emailsPerAddress = new SlidingWindowLimiter(3);

async function tooManyEmails(request: Request): Promise<boolean> {
  const path = authPathOf(new URL(request.url).pathname);
  if (!path || !EMAIL_SENDING_PATHS.has(path)) return false;
  const body = (await request
    .clone()
    .json()
    .catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  return !emailsPerConnection.take(clientAddress(request.headers)) || (email !== "" && !emailsPerAddress.take(email));
}

export const GET = (request: Request) => {
  if (isClosedAuthPath(new URL(request.url).pathname)) return notFound();
  if (!new URL(request.url).searchParams.getAll("callbackURL").every(isSafeCallback)) {
    return new Response("Invalid callbackURL", { status: 400 });
  }
  return handler.GET(request);
};

export const POST = async (request: Request) => {
  if (isClosedAuthPath(new URL(request.url).pathname)) return notFound();
  if (await tooManyEmails(request)) return Response.json({ code: "TOO_MANY_REQUESTS" }, { status: 429 });
  return handler.POST(request);
};
