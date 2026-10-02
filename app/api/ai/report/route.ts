import { NextRequest, NextResponse } from "next/server";

import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { readJsonBody } from "@/features/running/server/read-json-body";
import { aiReportLimiter, emailAiReport, findCoachAnswer } from "@/features/ai-report/server/ai-report.server";
import { aiReportSchema } from "@/features/ai-report/model/ai-report";

export const runtime = "nodejs";

/** An excerpt of 4000 characters and a reason of 500, even in 4-byte characters, with room for the JSON around them */
const MAX_BODY_BYTES = 32_000;

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/ai/report — a signed-in member flags an AI answer of the coach or a result of the Chef IA (Google Play
 * policy on AI-generated content). The report is e-mailed to the contact address; nothing is stored.
 * Body { source: "coach" | "chef", messageId?, excerpt, reason? } → 200 { ok: true }. For a coach answer with an id, the
 * text in the e-mail is the saved answer, never the one sent by the app; any other text is labelled unverified.
 * Errors { error }: 400 INVALID_INPUT, 401 UNAUTHORIZED, 404 NOT_FOUND (no such coach answer in this member's
 * conversations), 413, 415, 429 RATE_LIMITED (10 reports an hour), 503 NOT_SENT (the e-mail could not leave).
 */
export async function POST(req: NextRequest) {
  const session = await getMobileCompatibleSession(req);
  if (!session?.user) return json({ error: "UNAUTHORIZED" }, 401);

  const body = await readJsonBody(req, { maxBytes: MAX_BODY_BYTES, maxDecodedBytes: MAX_BODY_BYTES });
  if (!body.ok) return json({ error: body.error }, body.status);
  const parsed = aiReportSchema.safeParse(body.value);
  if (!parsed.success) return json({ error: "INVALID_INPUT" }, 400);

  const { id: userId, email } = session.user;
  // Counted before the lookup: message ids of other members cannot be tried in a loop either
  if (!aiReportLimiter.take(userId)) return json({ error: "RATE_LIMITED" }, 429);

  const { source, messageId, reason } = parsed.data;
  let excerpt = parsed.data.excerpt;
  const saved = source === "coach" && messageId !== undefined;
  if (saved) {
    const answer = await findCoachAnswer(userId, messageId);
    if (answer === null) return json({ error: "NOT_FOUND" }, 404);
    excerpt = answer;
  }

  try {
    await emailAiReport({ userId, userEmail: email, source, messageId, excerpt, reason, saved, date: new Date() });
  } catch (error) {
    console.error(`[ai-report] ${source} report not sent: ${error instanceof Error ? error.message : String(error)}`);
    return json({ error: "NOT_SENT" }, 503);
  }
  // Never the reported text or the reason in the logs
  console.info(`[ai-report] ${source} report sent`);
  return json({ ok: true });
}
