import Anthropic from "@anthropic-ai/sdk";

import { AiProviderError, failureFromStatus } from "../model/ai-provider-error";

/** One Anthropic client per key (the SDK keeps its connections). One quick retry (429, 529, 5xx), then the next key. */
const clients = new Map<string, Anthropic>();

export function anthropicClient(apiKey: string, timeoutMs: number): Anthropic {
  const cacheKey = `${timeoutMs}:${apiKey}`;
  let client = clients.get(cacheKey);
  if (!client) {
    client = new Anthropic({ apiKey, timeout: timeoutMs, maxRetries: 1 });
    clients.set(cacheKey, client);
  }
  return client;
}

/** An Anthropic SDK failure as an AiProviderError (typed classes, most specific first). */
export function anthropicFailure(error: unknown, signal?: AbortSignal): AiProviderError {
  if (error instanceof AiProviderError) return error;
  if (signal?.aborted || error instanceof Anthropic.APIUserAbortError) return new AiProviderError("aborted", "Stopped");
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AiProviderError("auth", error.message, error.status);
  }
  if (error instanceof Anthropic.NotFoundError) return new AiProviderError("model", error.message, error.status);
  if (error instanceof Anthropic.APIConnectionError) return new AiProviderError("unavailable", error.message);
  if (error instanceof Anthropic.APIError && typeof error.status === "number") return failureFromStatus(error.status, error.message);
  return new AiProviderError("unavailable", error instanceof Error ? error.message : String(error));
}
