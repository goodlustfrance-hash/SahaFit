import Anthropic from "@anthropic-ai/sdk";

import { AiProviderError, failureFromStatus, providerMessage } from "../model/ai-provider-error";

/**
 * One Anthropic client per key (the SDK keeps its connections). One quick retry (429, 529, 5xx), then the next key.
 * Each request sets its own time limit and passes a signal that also ends the retry (anthropicRequest).
 */
const clients = new Map<string, Anthropic>();

export function anthropicClient(apiKey: string): Anthropic {
  let client = clients.get(apiKey);
  if (!client) {
    client = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 1 });
    clients.set(apiKey, client);
  }
  return client;
}

/**
 * The options of one request: `timeoutMs` per attempt, and a signal that stops the request (retry included) when the
 * member stops or when `timeoutMs` is over, so that a retry cannot double the time.
 */
export function anthropicRequest(timeoutMs: number, signal?: AbortSignal): { timeout: number; signal: AbortSignal } {
  const limit = AbortSignal.timeout(timeoutMs);
  return { timeout: timeoutMs, signal: signal ? AbortSignal.any([signal, limit]) : limit };
}

/**
 * An Anthropic SDK failure as an AiProviderError (typed classes, most specific first). `signal` is the member's: only
 * its abort counts as "aborted"; the request's own time limit is "unavailable" (the next key is tried).
 */
export function anthropicFailure(error: unknown, signal?: AbortSignal): AiProviderError {
  if (error instanceof AiProviderError) return error;
  if (signal?.aborted) return new AiProviderError("aborted", "Stopped");
  if (error instanceof Anthropic.APIUserAbortError) return new AiProviderError("unavailable", "No answer in time");
  if (error instanceof Anthropic.APIError) {
    const message = error.error ? providerMessage(JSON.stringify(error.error)) : providerMessage(error.message);
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      return new AiProviderError("auth", message, error.status);
    }
    if (error instanceof Anthropic.NotFoundError) return new AiProviderError("model", message, error.status);
    if (typeof error.status === "number") return failureFromStatus(error.status, JSON.stringify(error.error ?? message));
    return new AiProviderError("unavailable", message);
  }
  return new AiProviderError("unavailable", error instanceof Error ? error.message : String(error));
}
