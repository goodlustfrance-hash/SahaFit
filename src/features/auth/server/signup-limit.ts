import { SlidingWindowLimiter } from "@/features/fridge/server/fridge-rate-limit";

/**
 * Accounts created per connection, and confirmation e-mails sent per address, in an hour. A sign-up through the
 * server (the form's Server Action, the app's /api/auth/signup) skips better-auth's own limit, and each one sends an
 * e-mail to the address given and to the admin: without this a script could flood any inbox. Kept in the memory of
 * the server instance, like the other limits: a brake, not an exact count.
 */
export const SIGNUPS_PER_CONNECTION_PER_HOUR = 5;
export const SIGNUPS_PER_ADDRESS_PER_HOUR = 3;

const byConnection = new SlidingWindowLimiter(SIGNUPS_PER_CONNECTION_PER_HOUR);
const byAddress = new SlidingWindowLimiter(SIGNUPS_PER_ADDRESS_PER_HOUR);

/** The visitor's IP address as Vercel (or the proxy in front of the server) gives it. */
export function clientAddress(headers: Headers): string {
  return headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** True when this sign-up may go ahead (it is then counted). */
export function takeSignUp(headers: Headers, email: string, now: number = Date.now()): boolean {
  return byConnection.take(clientAddress(headers), now) && byAddress.take(email.trim().toLowerCase(), now);
}
