import { NextRequest } from "next/server";

import { prisma } from "@/shared/lib/prisma";
import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { RUN_SYNC_OWNER_HEADER } from "@/features/running/sync/run-sync.schema";
import { getRunSessionDetail } from "@/features/running/server/run-sessions.server";
import { logRunApiError, RUN_API_ERRORS, runJson, runOwnerMatches } from "@/features/running/server/run-api";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/running/sessions/[id] — one run with its events, fixes and step samples. 404 when not visible.
 * 409 ACCOUNT_MISMATCH when X-Run-Owner names another account than the session's.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getMobileCompatibleSession(req);
    if (!session?.user) return runJson(RUN_API_ERRORS.unauthorized, 401);
    if (!runOwnerMatches(req.headers.get(RUN_SYNC_OWNER_HEADER), session.user.id)) return runJson(RUN_API_ERRORS.accountMismatch, 409);

    const { id } = await params;
    if (!UUID.test(id)) return runJson(RUN_API_ERRORS.invalidInput, 400);

    const detail = await getRunSessionDetail(prisma, session.user.id, id);
    if (!detail) return runJson(RUN_API_ERRORS.notFound, 404);
    return runJson({ session: detail });
  } catch (error) {
    logRunApiError("detail", error);
    return runJson(RUN_API_ERRORS.internal, 500);
  }
}
