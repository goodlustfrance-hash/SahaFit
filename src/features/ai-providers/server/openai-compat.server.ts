import { PROVIDER_INFO, REASONING_HEADROOM_TOKENS, reasoningOf, thinksByDefault } from "../model/provider-kinds";
import { AiProviderError, failureFromStatus, providerMessage } from "../model/ai-provider-error";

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
  /** Gemini's thought signature: sent back unchanged with the call, or Gemini 3 refuses the next round */
  extra_content?: Record<string, unknown>;
}

export type CompatMessage =
  | { role: "system" | "user"; content: string | CompatPart[] }
  | { role: "assistant"; content: string | null; tool_calls?: CompatToolCall[]; reasoning_details?: unknown[] }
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
  /** The model declined (OpenAI's refusal field), with no text */
  refusal: string | null;
  /** OpenRouter's reasoning blocks: sent back with the tool calls, as its documentation asks */
  reasoningDetails: unknown[];
  inputTokens: number;
  outputTokens: number;
}

type ToolCallPiece = {
  index?: number;
  id?: string;
  function?: { name?: string; arguments?: string };
  extra_content?: Record<string, unknown>;
};
type ReasoningDetail = { type?: string; index?: number; text?: string; summary?: string; signature?: string; data?: string };

interface CompatChunk {
  error?: { message?: string };
  choices?: Array<{
    delta?: { content?: string | null; refusal?: string | null; tool_calls?: ToolCallPiece[]; reasoning_details?: ReasoningDetail[] };
    message?: { content?: string | null; tool_calls?: CompatToolCall[]; refusal?: string | null; reasoning_details?: unknown[] };
    finish_reason?: string | null;
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
}

/** The providers that send the token counts at the end of a stream only when asked (the others refuse the option) */
const STREAM_USAGE_OPTION: ReadonlySet<ProviderKind> = new Set(["openai", "deepseek", "openrouter"]);

export function compatBody(
  config: CompatConfig,
  request: CompatRequest,
  stream: boolean,
  { withReasoning = true }: { withReasoning?: boolean } = {},
): Record<string, unknown> {
  const info = PROVIDER_INFO[config.kind];
  const reasoning = withReasoning ? reasoningOf(config.kind, config.model) : null;
  const body: Record<string, unknown> = {
    model: config.model,
    messages: request.messages,
    [info.maxTokensParam]: request.maxTokens + (thinksByDefault(config.kind, config.model) ? REASONING_HEADROOM_TOKENS : 0),
  };
  if (reasoning) {
    if (config.kind === "openrouter") body.reasoning = { effort: reasoning.effort };
    else body.reasoning_effort = reasoning.effort;
  }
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
  const timeout = AbortSignal.timeout(Math.max(1, timeoutMs));
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const stream = Boolean(onText);
  const send = (withReasoning: boolean) =>
    fetch(`${PROVIDER_INFO[config.kind].baseUrl}/chat/completions`, {
      method: "POST",
      headers: headers(config),
      body: JSON.stringify(compatBody(config, request, stream, { withReasoning })),
      signal: combined,
    });
  let response: Response;
  try {
    response = await send(true);
    // A model the list does not know may refuse the thinking setting: asked once more without it
    if (response.status === 400 && reasoningOf(config.kind, config.model)) {
      const body = await response.text().catch(() => "");
      response = /reasoning/i.test(body) ? await send(false) : new Response(body, { status: 400 });
    }
  } catch (error) {
    throw networkFailure(error, signal);
  }
  if (!response.ok) throw failureFromStatus(response.status, await response.text().catch(() => ""));

  try {
    // Some providers answer a streamed request with a plain JSON body (an error, or the whole answer, status 200)
    const isJson = (response.headers.get("content-type") ?? "").includes("application/json");
    if (stream && isJson) {
      const result = resultOf((await response.json()) as CompatChunk);
      if (result.text) onText!(result.text);
      return result;
    }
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

const streamError = (message: string | undefined) => new AiProviderError("unavailable", providerMessage(message ?? "Provider error"));

function resultOf(body: CompatChunk): CompatResult {
  if (body.error) throw streamError(body.error.message);
  const choice = body.choices?.[0];
  return {
    text: choice?.message?.content ?? "",
    toolCalls: choice?.message?.tool_calls ?? [],
    finishReason: choice?.finish_reason ?? null,
    refusal: choice?.message?.refusal ?? null,
    reasoningDetails: choice?.message?.reasoning_details ?? [],
    inputTokens: body.usage?.prompt_tokens ?? 0,
    outputTokens: body.usage?.completion_tokens ?? 0,
  };
}

/** Reads a server-sent events answer: text pieces, tool calls assembled from their pieces, then the token counts. */
export async function readStream(response: Response, onText: (delta: string) => void): Promise<CompatResult> {
  const result: CompatResult = {
    text: "",
    toolCalls: [],
    finishReason: null,
    refusal: null,
    reasoningDetails: [],
    inputTokens: 0,
    outputTokens: 0,
  };
  const calls = new Map<number, CompatToolCall>();
  const details: ReasoningDetail[] = [];
  // Most providers number the pieces of each call (index); some send whole calls without a number: each one then
  // gets the next free place, and a piece with neither id nor name continues the call before it
  let nextSlot = 0;
  let lastSlot = 0;
  const reader = response.body?.getReader();
  if (!reader) throw new AiProviderError("bad_output", "Empty answer");
  const decoder = new TextDecoder();
  let buffer = "";

  const addPiece = (piece: ToolCallPiece) => {
    let slot: number;
    if (typeof piece.index === "number") slot = piece.index;
    else if (piece.id || piece.function?.name) slot = nextSlot;
    else slot = lastSlot;
    const current = calls.get(slot);
    // A new id where a call already sits: another call that reused the number
    if (current?.id && piece.id && piece.id !== current.id) slot = Math.max(nextSlot, slot + 1);
    nextSlot = Math.max(nextSlot, slot + 1);
    lastSlot = slot;
    const call = calls.get(slot) ?? { id: "", type: "function" as const, function: { name: "", arguments: "" } };
    if (piece.id) call.id = piece.id;
    if (piece.function?.name) call.function.name += piece.function.name;
    if (piece.function?.arguments) call.function.arguments += piece.function.arguments;
    if (piece.extra_content) call.extra_content = { ...call.extra_content, ...piece.extra_content };
    calls.set(slot, call);
  };

  const addDetail = (detail: ReasoningDetail) => {
    const same = details.find((item) => item.type === detail.type && item.index !== undefined && item.index === detail.index);
    if (!same) {
      details.push({ ...detail });
      return;
    }
    if (detail.text) same.text = (same.text ?? "") + detail.text;
    if (detail.summary) same.summary = (same.summary ?? "") + detail.summary;
    if (detail.data) same.data = (same.data ?? "") + detail.data;
    if (detail.signature) same.signature = detail.signature;
  };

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
    if (chunk.error) throw streamError(chunk.error.message);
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
    // A refusal is never shown as the coach's words: the caller decides
    if (delta?.refusal) result.refusal = (result.refusal ?? "") + delta.refusal;
    for (const piece of delta?.tool_calls ?? []) addPiece(piece);
    for (const detail of delta?.reasoning_details ?? []) addDetail(detail);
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
  result.toolCalls = [...calls.entries()]
    .sort(([a], [b]) => a - b)
    .filter(([, call]) => call.function.name)
    .map(([slot, call]) => ({ ...call, id: call.id || `call_${slot}` }));
  result.reasoningDetails = details;
  return result;
}
