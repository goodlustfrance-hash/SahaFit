import { NextRequest } from "next/server";

import { prisma } from "@/shared/lib/prisma";
import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { RUN_SYNC_OWNER_HEADER } from "@/features/running/sync/run-sync.schema";
import { exportRunSessions } from "@/features/running/server/run-sessions.server";
import { logRunApiError, RUN_API_ERRORS, runJson, runOwnerMatches } from "@/features/running/server/run-api";

export const runtime = "nodejs";

/**
 * GET /api/running/export — every run of the signed-in user with its log, as a JSON attachment.
 * Streamed one run at a time: the size of the history does not change the memory used.
 * 409 ACCOUNT_MISMATCH when X-Run-Owner names another account than the session's.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getMobileCompatibleSession(req);
    if (!session?.user) return runJson(RUN_API_ERRORS.unauthorized, 401);
    if (!runOwnerMatches(req.headers.get(RUN_SYNC_OWNER_HEADER), session.user.id)) return runJson(RUN_API_ERRORS.accountMismatch, 409);

    const now = new Date();
    const pieces = exportRunSessions(prisma, session.user.id, now);
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const { done, value } = await pieces.next();
          if (done) controller.close();
          else controller.enqueue(encoder.encode(value));
        } catch (error) {
          logRunApiError("export", error);
          controller.error(error);
        }
      },
      async cancel() {
        await pieces.return(undefined);
      },
    });

    const filename = `sahafit-running-${now.toISOString().slice(0, 10)}.json`;
    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    logRunApiError("export", error);
    return runJson(RUN_API_ERRORS.internal, 500);
  }
}
