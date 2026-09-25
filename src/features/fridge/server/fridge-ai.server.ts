import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import Anthropic from "@anthropic-ai/sdk";

import { detectionAnswerSchema, mealPlanAnswerSchema, normalizeDetection, normalizeMealPlan } from "../model/fridge-schema";
import { detectionSystemPrompt, detectionUserText, mealPlanSystemPrompt, mealPlanUserText } from "../model/fridge-prompts";

import type { CookRequest, DetectRequest, Detection, MealPlan } from "../model/fridge-schema";

/**
 * Claude calls of "What's in my fridge" (server only: the API key never reaches the browser).
 * - Model: Claude Opus 5, with the server-side fallback that re-runs a declined request on another model in the same call.
 * - Structured outputs: the answer is parsed against the zod schema, then cleaned (normalizeDetection / normalizeMealPlan).
 * - Effort: low for reading the photos, medium for the recipes (quantities and nutrition need some reasoning).
 */
const MODEL = "claude-opus-5";
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export class FridgeAiError extends Error {
  constructor(
    readonly code: "not_configured" | "refused" | "busy" | "unavailable" | "empty",
    message: string,
  ) {
    super(message);
  }
}

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) throw new FridgeAiError("not_configured", "ANTHROPIC_API_KEY is not set");
  // 100 s per attempt and one retry (429, 529, 5xx, network): the route stops at 120 s, a slow first attempt is not
  // retried in time and the user gets the "took too long" message
  client ??= new Anthropic({ timeout: 100_000, maxRetries: 1 });
  return client;
}

/** Turns an SDK failure into one of our codes (typed classes, most specific first). */
function asFridgeError(error: unknown): FridgeAiError {
  if (error instanceof FridgeAiError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new FridgeAiError("not_configured", error.message);
  }
  if (error instanceof Anthropic.RateLimitError) return new FridgeAiError("busy", error.message);
  if (error instanceof Anthropic.APIError) return new FridgeAiError("unavailable", `${error.status ?? ""} ${error.message}`);
  return new FridgeAiError("unavailable", error instanceof Error ? error.message : String(error));
}

export async function detectIngredients(request: DetectRequest): Promise<Detection> {
  try {
    const response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: detectionSystemPrompt(request.locale),
      output_config: { effort: "low", format: betaZodOutputFormat(detectionAnswerSchema) },
      messages: [
        {
          role: "user",
          content: [
            ...request.images.map((image) => ({
              type: "image" as const,
              source: { type: "base64" as const, media_type: image.mediaType, data: image.data },
            })),
            { type: "text" as const, text: detectionUserText },
          ],
        },
      ],
    });
    if (response.stop_reason === "refusal") throw new FridgeAiError("refused", "The request was declined");
    if (!response.parsed_output) throw new FridgeAiError("empty", `No parsed answer (stop reason ${response.stop_reason})`);
    return normalizeDetection(response.parsed_output);
  } catch (error) {
    throw asFridgeError(error);
  }
}

export async function planMeals(request: CookRequest): Promise<MealPlan> {
  try {
    const response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: mealPlanSystemPrompt(request),
      output_config: { effort: "medium", format: betaZodOutputFormat(mealPlanAnswerSchema) },
      messages: [{ role: "user", content: mealPlanUserText(request.ingredients) }],
    });
    if (response.stop_reason === "refusal") throw new FridgeAiError("refused", "The request was declined");
    if (!response.parsed_output) throw new FridgeAiError("empty", `No parsed answer (stop reason ${response.stop_reason})`);
    const plan = normalizeMealPlan(response.parsed_output);
    if (plan.dishes.length === 0) throw new FridgeAiError("empty", "No usable dish in the answer");
    return plan;
  } catch (error) {
    throw asFridgeError(error);
  }
}
