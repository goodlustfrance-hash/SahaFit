import { NextRequest } from "next/server";

import { prisma } from "@/shared/lib/prisma";
import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { describeIssues, RUN_SYNC_LIMITS, RUN_SYNC_OWNER_HEADER, runSyncEnvelopeSchema } from "@/features/running/sync/run-sync.schema";
import { hasHealthDataConsent } from "@/features/running/server/run-weight-privacy";
import { applySyncRequest } from "@/features/running/server/run-sessions.server";
import { logRunApiError, RUN_API_ERRORS, runJson, runOwnerMatches } from "@/features/running/server/run-api";
import { readJsonBody } from "@/features/running/server/read-json-body";

export const runtime = "nodejs";

/**
 * POST /api/running/sync — uploads finished runs and deletions of the signed-in user.
 * Body: { sessions: RunSessionPayload[] (max 3), deletions: { id, revision }[] (max 200) }, JSON, optionally gzip.
 * Optional header X-Run-Owner (URI-encoded user id): the account the client means to send as. When it is not the
 * account of the session cookie (an account switch during a sync, or in another tab), nothing is written: 409.
 * It never grants access: the session user stays the only owner.
 * Without the health-data consent of the fitness profile, runs are stored without the body weight.
 * 200 { results }, 400 INVALID_INPUT (with issue paths only), 401, 409 ACCOUNT_MISMATCH, 413 (> 4 MB), 415 (not JSON).
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getMobileCompatibleSession(req);
    if (!session?.user) return runJson(RUN_API_ERRORS.unauthorized, 401);
    if (!runOwnerMatches(req.headers.get(RUN_SYNC_OWNER_HEADER), session.user.id)) return runJson(RUN_API_ERRORS.accountMismatch, 409);

    const body = await readJsonBody(req, { maxBytes: RUN_SYNC_LIMITS.maxBodyBytes, maxDecodedBytes: RUN_SYNC_LIMITS.maxDecodedBodyBytes });
    if (!body.ok) return runJson({ error: body.error }, body.status);

    const envelope = runSyncEnvelopeSchema.safeParse(body.value);
    if (!envelope.success) return runJson({ ...RUN_API_ERRORS.invalidInput, issues: describeIssues(envelope.error) }, 400);

    // Health data: a device that has not seen a consent withdrawal (or recorded offline with a cached weight) never
    // stores the weight again
    const withoutWeight = envelope.data.sessions.length > 0 && !(await hasHealthDataConsent(prisma, session.user.id));
    const results = await applySyncRequest(prisma, session.user.id, envelope.data, new Date(), { withoutWeight });
    return runJson({ results });
  } catch (error) {
    logRunApiError("sync", error);
    return runJson(RUN_API_ERRORS.internal, 500);
  }
}
