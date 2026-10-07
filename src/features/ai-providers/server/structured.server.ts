import * as z4 from "zod/v4";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

import { AiProviderError } from "../model/ai-provider-error";
import { timeLeft, withProviders } from "./providers.server";
import { compatComplete } from "./openai-compat.server";
import { anthropicClient, anthropicFailure, anthropicRequest } from "./anthropic.server";

import type Anthropic from "@anthropic-ai/sdk";
import type { ProviderAttempt, ResolvedProvider } from "./providers.server";
import type { CompatPart } from "./openai-compat.server";

/**
 * An answer that must follow a JSON schema (Chef IA, analysis of the coach's messages), with photos or not, from the
 * first AI key that gives a valid one. Anthropic: structured outputs; the others: JSON mode, then the answer is
 * validated against the same schema (an invalid answer moves to the next key).
 */

export interface JsonImage {
  mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  /** base64, without the data: prefix */
  data: string;
}

export interface JsonRequest<Schema extends z4.ZodType> {
  /** For the logs: "fridge detect", "coach analysis"… */
  purpose: string;
  system: string;
  text: string;
  images?: JsonImage[];
  schema: Schema;
  maxTokens: number;
  /** Per key */
  timeoutMs: number;
  /** When the whole chain must be over (a Date.now() value), so that the route ends before its time limit */
  deadline?: number;
}

export interface JsonResult<T> {
  data: T;
  provider: ResolvedProvider;
  inputTokens: number;
  outputTokens: number;
}

/** The schema as JSON Schema for the providers that take one (without the $schema key some refuse) */
export function jsonSchemaOf(schema: z4.ZodType): Record<string, unknown> {
  const { $schema: _ignored, ...rest } = z4.toJSONSchema(schema) as Record<string, unknown>;
  return rest;
}

/** The JSON in an answer, even when the model wrapped it in a ``` block or a sentence. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : text).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start === -1 || end <= start) throw new AiProviderError("bad_output", "The answer is not JSON");
    try {
      return JSON.parse(candidate.slice(start, end + 1));
    } catch {
      throw new AiProviderError("bad_output", "The answer is not JSON");
    }
  }
}

async function viaAnthropic<Schema extends z4.ZodType>(
  provider: ResolvedProvider,
  request: JsonRequest<Schema>,
  attempt: ProviderAttempt,
): Promise<JsonResult<z4.infer<Schema>>> {
  const content: Anthropic.ContentBlockParam[] = [
    ...(request.images ?? []).map((image) => ({
      type: "image" as const,
      source: { type: "base64" as const, media_type: image.mediaType, data: image.data },
    })),
    { type: "text" as const, text: request.text },
  ];
  try {
    const response = await anthropicClient(provider.apiKey).messages.parse(
      {
        model: provider.model,
        max_tokens: request.maxTokens,
        system: request.system,
        output_config: { format: zodOutputFormat(request.schema) },
        messages: [{ role: "user", content }],
      },
      anthropicRequest(Math.min(request.timeoutMs, timeLeft(attempt.deadline)), undefined, { retry: attempt.last }),
    );
    if (response.stop_reason === "refusal") throw new AiProviderError("refused", "The request was declined");
    if (!response.parsed_output) throw new AiProviderError("bad_output", `No parsed answer (stop reason ${response.stop_reason})`);
    return {
      data: response.parsed_output as z4.infer<Schema>,
      provider,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    };
  } catch (error) {
    throw anthropicFailure(error);
  }
}

async function viaCompat<Schema extends z4.ZodType>(
  provider: ResolvedProvider,
  request: JsonRequest<Schema>,
  attempt: ProviderAttempt,
): Promise<JsonResult<z4.infer<Schema>>> {
  if (provider.kind === "anthropic") throw new Error("Not an OpenAI-compatible provider");
  const schema = jsonSchemaOf(request.schema);
  const content: CompatPart[] = [
    ...(request.images ?? []).map((image) => ({
      type: "image_url" as const,
      image_url: { url: `data:${image.mediaType};base64,${image.data}` },
    })),
    { type: "text" as const, text: request.text },
  ];
  const result = await compatComplete(
    { kind: provider.kind, apiKey: provider.apiKey, model: provider.model },
    {
      messages: [
        // The schema in the instructions too: some providers only take "any JSON"
        {
          role: "system",
          content: `${request.system}\n\nAnswer with one JSON object only, following this JSON Schema:\n${JSON.stringify(schema)}`,
        },
        { role: "user", content: request.images?.length ? content : request.text },
      ],
      maxTokens: request.maxTokens,
      json: { name: "answer", schema },
    },
    { timeoutMs: Math.min(request.timeoutMs, timeLeft(attempt.deadline)) },
  );
  if ((result.finishReason === "content_filter" || result.refusal) && !result.text.trim()) {
    throw new AiProviderError("refused", result.refusal ?? "The request was declined");
  }
  if (!result.text.trim()) throw new AiProviderError("bad_output", `Empty answer (finish reason ${result.finishReason})`);
  const parsed = request.schema.safeParse(extractJson(result.text));
  if (!parsed.success)
    throw new AiProviderError("bad_output", `The answer does not follow the schema: ${parsed.error.issues[0]?.message ?? ""}`);
  return { data: parsed.data as z4.infer<Schema>, provider, inputTokens: result.inputTokens, outputTokens: result.outputTokens };
}

export async function generateJson<Schema extends z4.ZodType>(request: JsonRequest<Schema>): Promise<JsonResult<z4.infer<Schema>>> {
  const result = await withProviders(
    { vision: Boolean(request.images?.length) },
    (provider, attempt) =>
      provider.kind === "anthropic" ? viaAnthropic(provider, request, attempt) : viaCompat(provider, request, attempt),
    { deadline: request.deadline },
  );
  console.info(
    `[ai] ${request.purpose}: ${result.provider.kind}/${result.provider.model}, ${result.inputTokens} in, ${result.outputTokens} out`,
  );
  return result;
}
