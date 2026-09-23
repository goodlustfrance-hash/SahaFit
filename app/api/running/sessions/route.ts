import { NextRequest } from "next/server";

import { prisma } from "@/shared/lib/prisma";
import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { RUN_SYNC_OWNER_HEADER, runModeSchema } from "@/features/running/sync/run-sync.schema";
import { deleteAllRunSessions, listRunSessions } from "@/features/running/server/run-sessions.server";
import { logRunApiError, parseDateParam, RUN_API_ERRORS, runJson, runOwnerMatches } from "@/features/running/server/run-api";

export const runtime = "nodejs";

/**
 * GET /api/running/sessions?from&to&mode — runs of the signed-in user, newest first (max 500).
 * `from` (inclusive) and `to` (exclusive) filter startedAt, as epoch ms or ISO 8601 dates.
 * Every running route honours X-Run-Owner like /sync: 409 ACCOUNT_MISMATCH when it names another account than the
 * session's (see runOwnerMatches). 401 without a session.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getMobileCompatibleSession(req);
    if (!session?.user) return runJson(RUN_API_ERRORS.unauthorized, 401);
    if (!runOwnerMatches(req.headers.get(RUN_SYNC_OWNER_HEADER), session.user.id)) return runJson(RUN_API_ERRORS.accountMismatch, 409);

    const params = req.nextUrl.searchParams;
    const from = parseDateParam(params.get("from"));
    const to = parseDateParam(params.get("to"));
    const modeParam = params.get("mode");
    const mode = modeParam ? runModeSchema.safeParse(modeParam) : null;
    if (from === null || to === null || (mode && !mode.success)) return runJson(RUN_API_ERRORS.invalidInput, 400);

    const sessions = await listRunSessions(prisma, session.user.id, { from, to, mode: mode?.success ? mode.data : null });
    return runJson({ sessions });
  } catch (error) {
    logRunApiError("list", error);
    return runJson(RUN_API_ERRORS.internal, 500);
  }
}

/**
 * DELETE /api/running/sessions — deletes every run of the signed-in user (server tombstones). 409 ACCOUNT_MISMATCH
 * when X-Run-Owner names another account: a stale tab never deletes the runs of the account now signed in.
 */
export async function DELETE(req: NextRequest) {
  try {
    const session = await getMobileCompatibleSession(req);
    if (!session?.user) return runJson(RUN_API_ERRORS.unauthorized, 401);
    if (!runOwnerMatches(req.headers.get(RUN_SYNC_OWNER_HEADER), session.user.id)) return runJson(RUN_API_ERRORS.accountMismatch, 409);

    const deleted = await deleteAllRunSessions(prisma, session.user.id, new Date());
    return runJson({ deleted });
  } catch (error) {
    logRunApiError("delete all", error);
    return runJson(RUN_API_ERRORS.internal, 500);
  }
}
