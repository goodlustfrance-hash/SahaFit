import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import Anthropic from "@anthropic-ai/sdk";

import { detectionAnswerSchema, mealPlanAnswerSchema, normalizeDetection, normalizeMealPlan, normalizePlate, plateAnswerSchema } from "../model/fridge-schema";
import { detectionSystemPrompt, detectionUserText, mealPlanSystemPrompt, mealPlanUserText, plateSystemPrompt, plateUserText } from "../model/fridge-prompts";

import type { CookRequest, DetectRequest, Detection, MealPlan, PlateEstimate, PlateRequest } from "../model/fridge-schema";

/**
 * Claude calls of "What's in my fridge" (server only: the API key never reaches the browser).
 * - Model: Claude Haiku 4.5, chosen by the owner for its cost (about a tenth of a larger model per use): reading food
 *   on a photo, estimating a plate and writing everyday recipes does not need more. No extended thinking (the cheapest
 *   setting).
 * - Structured outputs: the answer is parsed against the zod schema, then cleaned (normalizeDetection, normalizeMealPlan
 *   or normalizePlate).
 * - The tokens of each call are logged (no content), to follow the cost.
 */
const MODEL = "claude-haiku-4-5";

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
  // 55 s per attempt and one retry (429, 529, 5xx, network): both fit in the route's 120 s
  client ??= new Anthropic({ timeout: 55_000, maxRetries: 1 });
  return client;
}

/** Tokens of a call, in the server logs (Vercel → Logs, "[fridge]"): input × $1 + output × $5 per million on Haiku 4.5. */
function logUsage(step: "detect" | "cook" | "plate", usage: Anthropic.Usage): void {
  console.info(`[fridge] ${step} tokens: ${usage.input_tokens} in, ${usage.output_tokens} out (${MODEL})`);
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

/** The photos as image blocks, then the text that asks about them. */
function photosMessage(images: DetectRequest["images"], text: string): Anthropic.MessageParam {
  return {
    role: "user",
    content: [
      ...images.map((image) => ({
        type: "image" as const,
        source: { type: "base64" as const, media_type: image.mediaType, data: image.data },
      })),
      { type: "text" as const, text },
    ],
  };
}

export async function detectIngredients(request: DetectRequest): Promise<Detection> {
  try {
    const response = await getClient().messages.parse({
      model: MODEL,
      max_tokens: 8000,
      system: detectionSystemPrompt(request.locale),
      output_config: { format: zodOutputFormat(detectionAnswerSchema) },
      messages: [photosMessage(request.images, detectionUserText)],
    });
    logUsage("detect", response.usage);
    if (response.stop_reason === "refusal") throw new FridgeAiError("refused", "The request was declined");
    if (!response.parsed_output) throw new FridgeAiError("empty", `No parsed answer (stop reason ${response.stop_reason})`);
    return normalizeDetection(response.parsed_output);
  } catch (error) {
    throw asFridgeError(error);
  }
}

export async function planMeals(request: CookRequest): Promise<MealPlan> {
  try {
    const response = await getClient().messages.parse({
      model: MODEL,
      max_tokens: 16000,
      system: mealPlanSystemPrompt(request),
      output_config: { format: zodOutputFormat(mealPlanAnswerSchema) },
      messages: [{ role: "user", content: mealPlanUserText(request.ingredients) }],
    });
    logUsage("cook", response.usage);
    if (response.stop_reason === "refusal") throw new FridgeAiError("refused", "The request was declined");
    if (!response.parsed_output) throw new FridgeAiError("empty", `No parsed answer (stop reason ${response.stop_reason})`);
    const plan = normalizeMealPlan(response.parsed_output);
    if (plan.dishes.length === 0) throw new FridgeAiError("empty", "No usable dish in the answer");
    return plan;
  } catch (error) {
    throw asFridgeError(error);
  }
}

/** No component in the estimate: no food on the photos (not an error, the page says so). */
export async function analyzePlate(request: PlateRequest): Promise<PlateEstimate> {
  try {
    const response = await getClient().messages.parse({
      model: MODEL,
      max_tokens: 8000,
      system: plateSystemPrompt(request.locale),
      output_config: { format: zodOutputFormat(plateAnswerSchema) },
      messages: [photosMessage(request.images, plateUserText)],
    });
    logUsage("plate", response.usage);
    if (response.stop_reason === "refusal") throw new FridgeAiError("refused", "The request was declined");
    if (!response.parsed_output) throw new FridgeAiError("empty", `No parsed answer (stop reason ${response.stop_reason})`);
    return normalizePlate(response.parsed_output);
  } catch (error) {
    throw asFridgeError(error);
  }
}
