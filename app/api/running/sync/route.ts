import { NextRequest } from "next/server";

import { prisma } from "@/shared/lib/prisma";
import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { describeIssues, RUN_SYNC_LIMITS, runSyncEnvelopeSchema } from "@/features/running/sync/run-sync.schema";
import { applySyncRequest } from "@/features/running/server/run-sessions.server";
import { logRunApiError, RUN_API_ERRORS, runJson } from "@/features/running/server/run-api";
import { readJsonBody } from "@/features/running/server/read-json-body";

export const runtime = "nodejs";

/**
 * POST /api/running/sync — uploads finished runs and deletions of the signed-in user.
 * Body: { sessions: RunSessionPayload[] (max 3), deletions: { id, revision }[] (max 200) }, JSON, optionally gzip.
 * 200 { results }, 400 INVALID_INPUT (with issue paths only), 401, 413 (> 4 MB), 415 (not JSON).
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getMobileCompatibleSession(req);
    if (!session?.user) return runJson(RUN_API_ERRORS.unauthorized, 401);

    const body = await readJsonBody(req, { maxBytes: RUN_SYNC_LIMITS.maxBodyBytes, maxDecodedBytes: RUN_SYNC_LIMITS.maxDecodedBodyBytes });
    if (!body.ok) return runJson({ error: body.error }, body.status);

    const envelope = runSyncEnvelopeSchema.safeParse(body.value);
    if (!envelope.success) return runJson({ ...RUN_API_ERRORS.invalidInput, issues: describeIssues(envelope.error) }, 400);

    const results = await applySyncRequest(prisma, session.user.id, envelope.data, new Date());
    return runJson({ results });
  } catch (error) {
    logRunApiError("sync", error);
    return runJson(RUN_API_ERRORS.internal, 500);
  }
}
