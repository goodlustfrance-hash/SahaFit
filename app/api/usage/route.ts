import { NextRequest, NextResponse } from "next/server";

import { incrementUsage } from "@/features/usage/server/usage.server";
import { isCountedUserAgent, isSameOriginRequest, usageCountSchema } from "@/features/usage/model/usage-request";
import { clientUsageLabel } from "@/features/usage/model/usage-events";
import { readJsonBody } from "@/features/running/server/read-json-body";
import { SlidingWindowLimiter } from "@/features/fridge/server/fridge-rate-limit";
import { clientAddress } from "@/features/auth/server/signup-limit";
import { TRUSTED_ORIGINS } from "@/features/auth/lib/better-auth";

export const runtime = "nodejs";

/** {"event":"guest_finish","label":"…"}: far more than a label of 40 characters (a longer one is stored as "other") */
const MAX_BODY_BYTES = 1024;

/**
 * Counts per connection and per hour: far above what a person's pages send (a visit, a workout, a few locked offers),
 * a brake on a script. Kept in the memory of the server instance, like the other limits.
 */
const USAGE_COUNTS_PER_ADDRESS_PER_HOUR = 60;
const limiter = new SlidingWindowLimiter(USAGE_COUNTS_PER_ADDRESS_PER_HOUR);

const noContent = () => new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/usage — an anonymous count from a page of the website (src/features/usage/lib/count-usage.ts).
 * Body { event: "visit" | "guest_start" | "guest_finish" | "paywall" | "offers", label? } → always 204, counted or not,
 * so a page never waits on it or learns anything from it. Counted only from a browser on SahaFit's own pages: never the
 * store apps (user agent "SahaFitApp/"), robots, other sites, nor over USAGE_COUNTS_PER_ADDRESS_PER_HOUR. The events
 * the server counts itself (signup, signup_source) are refused here. Only a visit keeps a label of its own (its source):
 * the other events keep one of their fixed labels, anything else is counted as "other" (clientUsageLabel).
 */
export async function POST(req: NextRequest) {
  if (!isCountedUserAgent(req.headers.get("user-agent")) || !isSameOriginRequest(req.headers, TRUSTED_ORIGINS)) return noContent();

  const body = await readJsonBody(req, { maxBytes: MAX_BODY_BYTES, maxDecodedBytes: MAX_BODY_BYTES });
  if (!body.ok) return noContent();
  const parsed = usageCountSchema.safeParse(body.value);
  if (!parsed.success) return noContent();

  if (!limiter.take(clientAddress(req.headers))) return noContent();
  await incrementUsage(parsed.data.event, clientUsageLabel(parsed.data.event, parsed.data.label));
  return noContent();
}
