/**
 * better-auth endpoints SahaFit closes or guards (paths after /api/auth, as better-auth names them).
 */

/**
 * The admin plugin's own HTTP endpoints. The app manages accounts through its Server Actions (features/admin/users),
 * which protect the owner account and cancel the Stripe subscription of a deleted account: these would skip both.
 */
export const ADMIN_PLUGIN_PATHS = [
  "/admin/set-role",
  "/admin/create-user",
  "/admin/list-users",
  "/admin/list-user-sessions",
  "/admin/ban-user",
  "/admin/unban-user",
  "/admin/impersonate-user",
  "/admin/stop-impersonating",
  "/admin/revoke-user-session",
  "/admin/revoke-user-sessions",
  "/admin/remove-user",
  "/admin/set-user-password",
  "/admin/has-permission",
  "/admin/get-user",
  "/admin/update-user",
];

/**
 * Endpoints nothing in the app calls over HTTP, closed so that they cannot be used against an account:
 * - linking or unlinking a Google account and reading the linked accounts or their tokens;
 * - signing up straight through better-auth: sign-ups go through the app (signUpAction, /api/auth/signup), which
 *   limits them per connection and per address. The server-side auth.api.signUpEmail keeps working;
 * - changing the session's own fields, and checking the account's password with a session (a way to guess it from a
 *   stolen session).
 */
export const UNUSED_AUTH_PATHS = [
  "/link-social",
  "/unlink-account",
  "/list-accounts",
  "/get-access-token",
  "/refresh-token",
  "/account-info",
  "/sign-up/email",
  "/update-session",
  "/verify-password",
];

export const CLOSED_AUTH_PATHS = [...ADMIN_PLUGIN_PATHS, ...UNUSED_AUTH_PATHS];

/**
 * better-auth's endpoints that act on the signed-in account. Their session check trusts the cookie cache (30 days),
 * which still carries a session that a password change or reset deleted: for these the session must still exist.
 * (Setting a first password is a server-only call since better-auth 1.6, with no address.)
 */
export const LIVE_SESSION_PATHS = new Set([
  "/update-user",
  "/change-password",
  "/change-email",
  "/delete-user",
  "/list-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
]);

/** better-auth endpoints that send an e-mail to the address given: limited per connection and per address. */
export const EMAIL_SENDING_PATHS = new Set(["/send-verification-email", "/request-password-reset"]);

/** The path after /api/auth as better-auth's router reads it, whatever the spelling (case, slashes, encoding); null if unreadable. */
export function authPathOf(pathname: string): string | null {
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const match = /^\/api\/auth(\/.*)?$/i.exec(path.replace(/\/{2,}/g, "/"));
  if (!match) return null;
  return (match[1] ?? "/").replace(/\/+$/, "").toLowerCase() || "/";
}

const CLOSED = new Set(CLOSED_AUTH_PATHS.map((path) => path.toLowerCase()));

/** A closed endpoint (admin plugin, unused account endpoints), or an address too odd to read. */
export function isClosedAuthPath(pathname: string): boolean {
  const path = authPathOf(pathname);
  return path === null || path.startsWith("/admin/") || path === "/admin" || CLOSED.has(path);
}
