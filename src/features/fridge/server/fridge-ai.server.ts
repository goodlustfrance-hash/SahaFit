import { detectionAnswerSchema, mealPlanAnswerSchema, normalizeDetection, normalizeMealPlan, normalizePlate, plateAnswerSchema } from "../model/fridge-schema";
import { detectionSystemPrompt, detectionUserText, mealPlanSystemPrompt, mealPlanUserText, plateSystemPrompt, plateUserText } from "../model/fridge-prompts";

import type { CookRequest, DetectRequest, Detection, MealPlan, PlateEstimate, PlateRequest } from "../model/fridge-schema";

import { generateJson } from "@/features/ai-providers/server/structured.server";
import { AiProviderError } from "@/features/ai-providers/model/ai-provider-error";

/**
 * AI calls of "What's in my fridge" (server only: the API keys never reach the browser), through the AI keys of
 * Admin → Fournisseurs IA (the first that answers; a photo analysis only goes to a key whose model reads photos).
 * - Model: the one set with each key (Claude Haiku 4.5 for the Vercel key, chosen by the owner for its cost).
 * - Structured answers: parsed against the zod schema, then cleaned (normalizeDetection, normalizeMealPlan or
 *   normalizePlate).
 * - The tokens of each call are logged (no content), to follow the cost.
 */

/** Per key; a failed key moves to the next one */
const TIMEOUT_MS = 55_000;
/** For the whole chain of keys: the route allows 120 s, and the use must be given back in time when all fail */
const CHAIN_MS = 105_000;

export class FridgeAiError extends Error {
  constructor(
    readonly code: "not_configured" | "refused" | "busy" | "unavailable" | "empty",
    message: string,
  ) {
    super(message);
  }
}

/** Turns a provider failure into one of our codes. */
function asFridgeError(error: unknown): FridgeAiError {
  if (error instanceof FridgeAiError) return error;
  if (!(error instanceof AiProviderError)) return new FridgeAiError("unavailable", error instanceof Error ? error.message : String(error));
  if (error.reason === "auth") return new FridgeAiError("not_configured", error.message);
  if (error.reason === "refused") return new FridgeAiError("refused", error.message);
  if (error.reason === "rate_limit") return new FridgeAiError("busy", error.message);
  if (error.reason === "bad_output") return new FridgeAiError("empty", error.message);
  return new FridgeAiError("unavailable", `${error.status ?? ""} ${error.message}`);
}

export async function detectIngredients(request: DetectRequest): Promise<Detection> {
  try {
    const { data } = await generateJson({
      purpose: "fridge detect",
      system: detectionSystemPrompt(request.locale),
      text: detectionUserText,
      images: request.images,
      schema: detectionAnswerSchema,
      maxTokens: 8000,
      timeoutMs: TIMEOUT_MS,
      deadline: Date.now() + CHAIN_MS,
    });
    return normalizeDetection(data);
  } catch (error) {
    throw asFridgeError(error);
  }
}

export async function planMeals(request: CookRequest): Promise<MealPlan> {
  try {
    const { data } = await generateJson({
      purpose: "fridge cook",
      system: mealPlanSystemPrompt(request),
      text: mealPlanUserText(request.ingredients),
      schema: mealPlanAnswerSchema,
      maxTokens: 16000,
      timeoutMs: TIMEOUT_MS,
      deadline: Date.now() + CHAIN_MS,
    });
    const plan = normalizeMealPlan(data);
    if (plan.dishes.length === 0) throw new FridgeAiError("empty", "No usable dish in the answer");
    return plan;
  } catch (error) {
    throw asFridgeError(error);
  }
}

/** No component in the estimate: no food on the photos (not an error, the page says so). */
export async function analyzePlate(request: PlateRequest): Promise<PlateEstimate> {
  try {
    const { data } = await generateJson({
      purpose: "fridge plate",
      system: plateSystemPrompt(request.locale),
      text: plateUserText,
      images: request.images,
      schema: plateAnswerSchema,
      maxTokens: 8000,
      timeoutMs: TIMEOUT_MS,
      deadline: Date.now() + CHAIN_MS,
    });
    return normalizePlate(data);
  } catch (error) {
    throw asFridgeError(error);
  }
}
