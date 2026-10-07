import { NextRequest, NextResponse } from "next/server";

import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { readJsonBody } from "@/features/running/server/read-json-body";
import { fridgeLimiter } from "@/features/fridge/server/fridge-rate-limit";
import { refundFridgeUse, reserveFridgeUse } from "@/features/fridge/server/fridge-quota.server";
import { hasFridgeConsent } from "@/features/fridge/server/fridge-consent.server";
import { analyzePlate, detectIngredients, FridgeAiError, planMeals } from "@/features/fridge/server/fridge-ai.server";
import { fridgeRequestSchema } from "@/features/fridge/model/fridge-schema";
import { fridgeUseKind } from "@/features/fridge/model/fridge-quota";

export const runtime = "nodejs";
/** Reading photos, estimating a plate and writing recipes takes from a few seconds to about a minute. */
export const maxDuration = 120;

/** Vercel refuses request bodies over 4.5 MB: three resized photos stay well under it. */
const MAX_BODY_BYTES = 4_400_000;

const STATUS: Record<FridgeAiError["code"], number> = {
  not_configured: 503,
  refused: 422,
  busy: 429,
  unavailable: 502,
  empty: 502,
};

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/nutrition/fridge — "What's in my fridge", for signed-in users (each request is a paid call to the AI).
 * Body { mode: "detect", locale, images[] } → 200 { ingredients, note, allowance }: the food seen on 1 to 3 photos.
 * Body { mode: "cook", locale, ingredients[], goal, diet, servings, calorieTarget } → 200 { dishes, dayMenu, shoppingTips, allowance }.
 * Body { mode: "plate", locale, images[] } → 200 { name, description, portion, components, total, confidence, note,
 * allowance }: the estimate of a ready plate on 1 or 2 photos; no component when no food was seen (the page says so).
 * Nothing reaches the AI before the member accepted the Chef IA card (fridge-consent.server.ts, App Store rule 5.1.2(i)).
 * A member has a free allowance of photo analyses (ingredients or plate) and menus (fridge-quota.ts): a use is taken
 * before the call and given back if it fails; "allowance" is what is left after this request.
 * Errors { error, allowance? }: 400 INVALID_INPUT, 401 UNAUTHORIZED, 402 QUOTA_EXCEEDED (free allowance used up), 403
 * CONSENT_REQUIRED (the card not accepted yet), 413, 415, 429 RATE_LIMITED or BUSY, 422 REFUSED, 502 UNAVAILABLE, 503
 * NOT_CONFIGURED (no AI key that works on the server) or QUOTA_UNAVAILABLE (the consent or the allowance could not be
 * read: a fridge_usage migration is missing?).
 */
export async function POST(req: NextRequest) {
  const session = await getMobileCompatibleSession(req);
  if (!session?.user) return json({ error: "UNAUTHORIZED" }, 401);

  const body = await readJsonBody(req, { maxBytes: MAX_BODY_BYTES, maxDecodedBytes: MAX_BODY_BYTES });
  if (!body.ok) return json({ error: body.error }, body.status);
  const parsed = fridgeRequestSchema.safeParse(body.value);
  if (!parsed.success) return json({ error: "INVALID_INPUT" }, 400);

  const userId = session.user.id;
  let consented: boolean;
  try {
    consented = await hasFridgeConsent(userId);
  } catch (error) {
    // Unknown is not yes: nothing is sent until the agreement can be read again
    console.error(`[fridge] consent unavailable: ${error instanceof Error ? error.message : String(error)}`);
    return json({ error: "QUOTA_UNAVAILABLE" }, 503);
  }
  if (!consented) return json({ error: "CONSENT_REQUIRED" }, 403);

  if (!fridgeLimiter.take(userId)) return json({ error: "RATE_LIMITED" }, 429);

  const kind = fridgeUseKind(parsed.data.mode);
  let reservation: Awaited<ReturnType<typeof reserveFridgeUse>>;
  try {
    reservation = await reserveFridgeUse(userId, kind);
  } catch (error) {
    // No call to the AI without counting it: the tool stays closed until the allowance can be read again
    console.error(`[fridge] allowance unavailable: ${error instanceof Error ? error.message : String(error)}`);
    return json({ error: "QUOTA_UNAVAILABLE" }, 503);
  }
  if (!reservation.ok) return json({ error: "QUOTA_EXCEEDED", allowance: reservation.allowance }, 402);

  const started = Date.now();
  const seconds = () => ((Date.now() - started) / 1000).toFixed(1);
  try {
    if (parsed.data.mode === "detect") {
      const detection = await detectIngredients(parsed.data);
      // Counts and timing only: never the photos or the food
      console.info(`[fridge] detect ok: ${parsed.data.images.length} photo(s), ${detection.ingredients.length} item(s), ${seconds()} s`);
      return json({ ...detection, allowance: reservation.allowance });
    }
    if (parsed.data.mode === "plate") {
      const estimate = await analyzePlate(parsed.data);
      // No component (no food seen) is an answer too: the use is spent, like a detection that finds nothing
      console.info(`[fridge] plate ok: ${parsed.data.images.length} photo(s), ${estimate.components.length} component(s), ${seconds()} s`);
      return json({ ...estimate, allowance: reservation.allowance });
    }
    const plan = await planMeals(parsed.data);
    console.info(`[fridge] cook ok: ${parsed.data.ingredients.length} ingredient(s), ${plan.dishes.length} dish(es), ${seconds()} s`);
    return json({ ...plan, allowance: reservation.allowance });
  } catch (error) {
    const failure = error instanceof FridgeAiError ? error : new FridgeAiError("unavailable", String(error));
    console.error(`[fridge] ${parsed.data.mode} failed after ${seconds()} s: ${failure.code} ${failure.message}`);
    // The user got nothing: the use is given back
    const allowance = await refundFridgeUse(userId, kind, reservation.paidWith, reservation.day).catch(() => undefined);
    return json({ error: failure.code === "busy" ? "BUSY" : failure.code.toUpperCase(), allowance }, STATUS[failure.code]);
  }
}
