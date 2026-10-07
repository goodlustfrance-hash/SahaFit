import { PROVIDER_INFO } from "../model/provider-kinds";
import { AiProviderError, failureFromStatus } from "../model/ai-provider-error";

import type { ProviderKind } from "../model/provider-kinds";

import { getServerUrl } from "@/shared/lib/server-url";
import { SiteConfig } from "@/shared/config/site-config";

/**
 * The OpenAI chat completions API, as OpenAI, Google Gemini, Mistral, DeepSeek and OpenRouter offer it: one request,
 * streamed (server-sent events) when the caller wants the text as it is written. No SDK: plain fetch.
 */

export type CompatPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export interface CompatToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type CompatMessage =
  | { role: "system" | "user"; content: string | CompatPart[] }
  | { role: "assistant"; content: string | null; tool_calls?: CompatToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface CompatTool {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface CompatConfig {
  kind: Exclude<ProviderKind, "anthropic">;
  apiKey: string;
  model: string;
}

export interface CompatRequest {
  messages: CompatMessage[];
  maxTokens: number;
  tools?: CompatTool[];
  toolChoice?: "auto" | "none";
  /** A JSON answer: following this schema when the provider can, else any JSON (the schema is in the instructions) */
  json?: { name: string; schema: Record<string, unknown> };
}

export interface CompatResult {
  text: string;
  toolCalls: CompatToolCall[];
  finishReason: string | null;
  inputTokens: number;
  outputTokens: number;
}

interface CompatChunk {
  error?: { message?: string };
  choices?: Array<{
    delta?: {
      content?: string | null;
      tool_calls?: Array<{ index?: number; id?: string; function?: { name?: string; arguments?: string } }>;
    };
    message?: { content?: string | null; tool_calls?: CompatToolCall[]; refusal?: string | null };
    finish_reason?: string | null;
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
}

/** The providers that send the token counts at the end of a stream only when asked (the others refuse the option) */
const STREAM_USAGE_OPTION: ReadonlySet<ProviderKind> = new Set(["openai", "deepseek", "openrouter"]);

export function compatBody(config: CompatConfig, request: CompatRequest, stream: boolean): Record<string, unknown> {
  const info = PROVIDER_INFO[config.kind];
  const body: Record<string, unknown> = {
    model: config.model,
    messages: request.messages,
    [info.maxTokensParam]: request.maxTokens,
  };
  if (request.tools?.length) {
    body.tools = request.tools;
    body.tool_choice = request.toolChoice ?? "auto";
  }
  if (request.json) {
    body.response_format =
      info.json === "schema"
        ? { type: "json_schema", json_schema: { name: request.json.name, schema: request.json.schema, strict: false } }
        : { type: "json_object" };
  }
  if (stream) {
    body.stream = true;
    if (STREAM_USAGE_OPTION.has(config.kind)) body.stream_options = { include_usage: true };
  }
  return body;
}

function headers(config: CompatConfig): Record<string, string> {
  return {
    "content-type": "application/json",
    authorization: `Bearer ${config.apiKey}`,
    // OpenRouter shows the calling app in its dashboard
    ...(config.kind === "openrouter" ? { "HTTP-Referer": getServerUrl(), "X-Title": SiteConfig.title } : {}),
  };
}

/**
 * One call. With `onText`, the answer is streamed and each piece of text is passed to it as it arrives. Throws an
 * AiProviderError.
 */
export async function compatComplete(
  config: CompatConfig,
  request: CompatRequest,
  { signal, timeoutMs, onText }: { signal?: AbortSignal; timeoutMs: number; onText?: (delta: string) => void },
): Promise<CompatResult> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const stream = Boolean(onText);
  let response: Response;
  try {
    response = await fetch(`${PROVIDER_INFO[config.kind].baseUrl}/chat/completions`, {
      method: "POST",
      headers: headers(config),
      body: JSON.stringify(compatBody(config, request, stream)),
      signal: combined,
    });
  } catch (error) {
    throw networkFailure(error, signal);
  }
  if (!response.ok) throw failureFromStatus(response.status, await response.text().catch(() => ""));

  try {
    if (!stream) return resultOf((await response.json()) as CompatChunk);
    return await readStream(response, onText!);
  } catch (error) {
    if (error instanceof AiProviderError) throw error;
    throw networkFailure(error, signal);
  }
}

function networkFailure(error: unknown, signal?: AbortSignal): AiProviderError {
  if (signal?.aborted) return new AiProviderError("aborted", "Stopped");
  const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
  return new AiProviderError("unavailable", timedOut ? "No answer in time" : error instanceof Error ? error.message : String(error));
}

function resultOf(body: CompatChunk): CompatResult {
  if (body.error) throw new AiProviderError("unavailable", body.error.message ?? "Provider error");
  const choice = body.choices?.[0];
  return {
    text: choice?.message?.content ?? "",
    toolCalls: choice?.message?.tool_calls ?? [],
    finishReason: choice?.finish_reason ?? null,
    inputTokens: body.usage?.prompt_tokens ?? 0,
    outputTokens: body.usage?.completion_tokens ?? 0,
  };
}

/** Reads a server-sent events answer: text pieces, tool calls assembled from their pieces, then the token counts. */
export async function readStream(response: Response, onText: (delta: string) => void): Promise<CompatResult> {
  const result: CompatResult = { text: "", toolCalls: [], finishReason: null, inputTokens: 0, outputTokens: 0 };
  const calls = new Map<number, CompatToolCall>();
  const reader = response.body?.getReader();
  if (!reader) throw new AiProviderError("bad_output", "Empty answer");
  const decoder = new TextDecoder();
  let buffer = "";

  const handle = (line: string): boolean => {
    if (!line.startsWith("data:")) return false;
    const data = line.slice(5).trim();
    if (data === "[DONE]") return true;
    let chunk: CompatChunk;
    try {
      chunk = JSON.parse(data) as CompatChunk;
    } catch {
      return false;
    }
    if (chunk.error) throw new AiProviderError("unavailable", chunk.error.message ?? "Provider error");
    if (chunk.usage) {
      result.inputTokens = chunk.usage.prompt_tokens ?? result.inputTokens;
      result.outputTokens = chunk.usage.completion_tokens ?? result.outputTokens;
    }
    const choice = chunk.choices?.[0];
    if (!choice) return false;
    const delta = choice.delta;
    if (delta?.content) {
      result.text += delta.content;
      onText(delta.content);
    }
    for (const piece of delta?.tool_calls ?? []) {
      const index = piece.index ?? 0;
      const call = calls.get(index) ?? { id: "", type: "function" as const, function: { name: "", arguments: "" } };
      if (piece.id) call.id = piece.id;
      if (piece.function?.name) call.function.name += piece.function.name;
      if (piece.function?.arguments) call.function.arguments += piece.function.arguments;
      calls.set(index, call);
    }
    if (choice.finish_reason) result.finishReason = choice.finish_reason;
    return false;
  };

  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split(/\r?\n/);
    buffer = done ? "" : (lines.pop() ?? "");
    let finished = false;
    for (const line of lines) finished = handle(line) || finished;
    if (finished || done) break;
  }
  await reader.cancel().catch(() => undefined);
  // Some providers give a tool call no id: one is made up, the answer to it is matched by order
  result.toolCalls = [...calls.entries()].sort(([a], [b]) => a - b).map(([index, call]) => ({ ...call, id: call.id || `call_${index}` }));
  return result;
}
