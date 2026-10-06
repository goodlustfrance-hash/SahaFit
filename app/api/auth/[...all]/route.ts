import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/features/auth/lib/better-auth";

const handler = toNextJsHandler(auth);

/**
 * The admin plugin's endpoints stay closed (better-auth.ts, disabledPaths), whatever the spelling of the address
 * (trailing slash, capitals, encoded characters): accounts are managed through the admin pages only.
 */
function isAdminPluginPath(request: Request): boolean {
  try {
    return /^\/api\/auth\/+admin(\/|$)/i.test(decodeURIComponent(new URL(request.url).pathname));
  } catch {
    return true;
  }
}

const notFound = () => new Response("Not Found", { status: 404 });

export const GET = (request: Request) => (isAdminPluginPath(request) ? notFound() : handler.GET(request));
export const POST = (request: Request) => (isAdminPluginPath(request) ? notFound() : handler.POST(request));
