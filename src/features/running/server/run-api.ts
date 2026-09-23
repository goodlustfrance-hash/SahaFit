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

/** Parses a date query parameter given as epoch milliseconds or as an ISO 8601 date; undefined when absent. */
export function parseDateParam(value: string | null): number | null | undefined {
  if (value === null || value.trim() === "") return undefined;
  const trimmed = value.trim();
  const ms = /^\d+$/.test(trimmed) ? Number(trimmed) : Date.parse(trimmed);
  return Number.isFinite(ms) && Math.abs(ms) <= 8.64e15 ? ms : null;
}
