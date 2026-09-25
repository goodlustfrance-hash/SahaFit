import { NextRequest, NextResponse } from "next/server";

import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { readJsonBody } from "@/features/running/server/read-json-body";
import { fridgeLimiter } from "@/features/fridge/server/fridge-rate-limit";
import { detectIngredients, FridgeAiError, planMeals } from "@/features/fridge/server/fridge-ai.server";
import { fridgeRequestSchema } from "@/features/fridge/model/fridge-schema";

export const runtime = "nodejs";
/** Reading photos and writing recipes takes from a few seconds to about a minute. */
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
 * POST /api/nutrition/fridge — "What's in my fridge", for signed-in users (each request is a paid call to Claude).
 * Body { mode: "detect", locale, images[] } → 200 { ingredients, note }: the food seen on 1 to 3 photos.
 * Body { mode: "cook", locale, ingredients[], goal, diet, servings, calorieTarget } → 200 { dishes, dayMenu, shoppingTips }.
 * Errors { error }: 400 INVALID_INPUT, 401 UNAUTHORIZED, 413, 415, 429 RATE_LIMITED or BUSY, 422 REFUSED,
 * 502 UNAVAILABLE, 503 NOT_CONFIGURED (no ANTHROPIC_API_KEY on the server).
 */
export async function POST(req: NextRequest) {
  const session = await getMobileCompatibleSession(req);
  if (!session?.user) return json({ error: "UNAUTHORIZED" }, 401);

  const body = await readJsonBody(req, { maxBytes: MAX_BODY_BYTES, maxDecodedBytes: MAX_BODY_BYTES });
  if (!body.ok) return json({ error: body.error }, body.status);
  const parsed = fridgeRequestSchema.safeParse(body.value);
  if (!parsed.success) return json({ error: "INVALID_INPUT" }, 400);

  if (!fridgeLimiter.take(session.user.id)) return json({ error: "RATE_LIMITED" }, 429);

  const started = Date.now();
  const seconds = () => ((Date.now() - started) / 1000).toFixed(1);
  try {
    if (parsed.data.mode === "detect") {
      const detection = await detectIngredients(parsed.data);
      // Counts and timing only: never the photos or the food
      console.info(`[fridge] detect ok: ${parsed.data.images.length} photo(s), ${detection.ingredients.length} item(s), ${seconds()} s`);
      return json(detection);
    }
    const plan = await planMeals(parsed.data);
    console.info(`[fridge] cook ok: ${parsed.data.ingredients.length} ingredient(s), ${plan.dishes.length} dish(es), ${seconds()} s`);
    return json(plan);
  } catch (error) {
    const failure = error instanceof FridgeAiError ? error : new FridgeAiError("unavailable", String(error));
    console.error(`[fridge] ${parsed.data.mode} failed after ${seconds()} s: ${failure.code} ${failure.message}`);
    return json({ error: failure.code === "busy" ? "BUSY" : failure.code.toUpperCase() }, STATUS[failure.code]);
  }
}
