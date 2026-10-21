import { NextResponse } from "next/server";

import { prisma } from "@/shared/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Neon wakes a sleeping database in a few seconds: past this, the check answers "error" instead of waiting */
const DB_TIMEOUT_MS = 3_000;

const NO_STORE = { "Cache-Control": "no-store" };

/** First 7 characters of the deployed commit (Vercel sets VERCEL_GIT_COMMIT_SHA), nothing elsewhere */
function deployedCommit(): { commit?: string } {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  return sha ? { commit: sha.slice(0, 7) } : {};
}

/** True when the database answers SELECT 1 within DB_TIMEOUT_MS; never throws, never says why it failed */
async function databaseAnswers(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), DB_TIMEOUT_MS);
  });
  try {
    return await Promise.race([prisma.$queryRaw`SELECT 1`.then(() => true), timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GET /api/health — for an uptime monitor: { status: "ok", time, commit } without touching the database, so a check
 * every 5 minutes never keeps Neon awake. With ?db=1 it also runs SELECT 1 (3 s at most) and answers 503
 * { status: "error", db: "error" } when the database does not answer; the error itself is never shown. Public, outside
 * the proxy matcher (/api), never cached. See docs/securite-production.md.
 */
export async function GET(request: Request) {
  const base = { time: new Date().toISOString(), ...deployedCommit() };
  if (new URL(request.url).searchParams.get("db") !== "1") {
    return NextResponse.json({ status: "ok", ...base }, { headers: NO_STORE });
  }
  if (!(await databaseAnswers())) {
    return NextResponse.json({ status: "error", db: "error", ...base }, { status: 503, headers: NO_STORE });
  }
  return NextResponse.json({ status: "ok", db: "ok", ...base }, { headers: NO_STORE });
}
