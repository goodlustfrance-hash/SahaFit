import { NextResponse } from "next/server";

/**
 * Small helpers shared by the app/api/running route handlers: private JSON responses and error logging that
 * never prints a payload (Prisma messages can quote query arguments, hence coordinates or personal values).
 */

const NO_STORE = { "Cache-Control": "private, no-store" } as const;

export function runJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export const RUN_API_ERRORS = {
  unauthorized: { error: "UNAUTHORIZED" },
  invalidInput: { error: "INVALID_INPUT" },
  notFound: { error: "NOT_FOUND" },
  /** The request names another account than the session's (X-Run-Owner): nothing was written. */
  accountMismatch: { error: "ACCOUNT_MISMATCH" },
  internal: { error: "INTERNAL_SERVER_ERROR" },
} as const;

/** Logs the kind of failure only (error name and code), never its message or data. */
export function logRunApiError(context: string, error: unknown): void {
  const name = error instanceof Error ? error.name : typeof error;
  const code = error && typeof error === "object" && "code" in error && typeof error.code === "string" ? error.code : null;
  console.error(`[running] ${context} failed`, code ? `${name} ${code}` : name);
}

/**
 * Header X-Run-Owner (RUN_SYNC_OWNER_HEADER, URI-encoded user id): the account the page means to act as. True
 * without the header (mobile app, older clients) or when it names the signed-in user; every running route answers
 * 409 ACCOUNT_MISMATCH otherwise (a tab still showing account A while the cookie is now account B's), so that
 * nothing of one account is listed, copied, exported or deleted in a view of another. It never grants access.
 */
export function runOwnerMatches(header: string | null, userId: string): boolean {
  if (header === null) return true;
  try {
    return decodeURIComponent(header) === userId;
  } catch {
    return false;
  }
}

/** Parses a date query parameter given as epoch milliseconds or as an ISO 8601 date; undefined when absent. */
export function parseDateParam(value: string | null): number | null | undefined {
  if (value === null || value.trim() === "") return undefined;
  const trimmed = value.trim();
  const ms = /^\d+$/.test(trimmed) ? Number(trimmed) : Date.parse(trimmed);
  return Number.isFinite(ms) && Math.abs(ms) <= 8.64e15 ? ms : null;
}
