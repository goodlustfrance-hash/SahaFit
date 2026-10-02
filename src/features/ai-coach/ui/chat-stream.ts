import { createAiEventParser } from "../model/protocol";

import type { AiChatMessage, AiErrorCode, AiStreamEvent } from "../model/protocol";

/** What the chat can report for a message: the API codes, plus a connection lost on the way. */
export type ChatErrorCode = AiErrorCode | "network";

export const CHAT_ERROR_CODES = [
  "unauthorized",
  "consent_required",
  "quota",
  "too_many",
  "too_long",
  "not_configured",
  "busy",
  "refused",
  "unavailable",
  "network",
] as const satisfies readonly ChatErrorCode[];

/** Errors a new try of the same text can fix (the others need a new day, a shorter text or another question). */
const RETRYABLE: ReadonlySet<ChatErrorCode> = new Set<ChatErrorCode>(["too_many", "busy", "unavailable", "network"]);

export const isRetryable = (code: ChatErrorCode) => RETRYABLE.has(code);

/**
 * A message as the chat shows it. History comes back "done"; the live answer is "waiting" (no text yet: typing dots),
 * then "streaming", and ends "done", "stopped" (the member pressed Stop) or "failed". A user message is "failed" when
 * its answer could not be obtained.
 */
export type ChatEntryStatus = "waiting" | "streaming" | "done" | "stopped" | "failed";

export interface ChatEntry extends AiChatMessage {
  status: ChatEntryStatus;
  /** The id of the message on the server, once saved (the live answer keeps its local id: it is the React key) */
  savedId?: string;
}

export function isChatErrorCode(value: unknown): value is ChatErrorCode {
  return typeof value === "string" && (CHAT_ERROR_CODES as readonly string[]).includes(value);
}

/** An HTTP error before the stream: the JSON `{ error }` wins, the status is the fallback. */
export function errorFromResponse(status: number, body: unknown): ChatErrorCode {
  const code = body && typeof body === "object" ? (body as { error?: unknown }).error : undefined;
  if (isChatErrorCode(code)) return code;
  if (status === 401) return "unauthorized";
  if (status === 403) return "consent_required";
  if (status === 413) return "too_long";
  if (status === 429) return "too_many";
  if (status === 503) return "not_configured";
  return "unavailable";
}

/** A stream event applied to the live answer (start, done and error are handled by the chat itself). */
export function applyToAnswer(entry: ChatEntry, event: AiStreamEvent): ChatEntry {
  switch (event.type) {
    case "text":
      if (!event.delta) return entry;
      return { ...entry, content: entry.content + event.delta, status: "streaming" };
    case "module": {
      const { link } = event;
      if (!link || typeof link.href !== "string" || entry.modules.some((item) => item.module === link.module)) return entry;
      return { ...entry, modules: [...entry.modules, link] };
    }
    case "done":
      return { ...entry, status: "done", savedId: event.messageId };
    default:
      return entry;
  }
}

/**
 * Reads an NDJSON body to its end, one event per line. Chunks may cut a line (or a multi-byte character) anywhere:
 * the decoder keeps the partial bytes (stream: true) and the parser the partial line. Rejects when the request is
 * aborted or the connection drops.
 */
export async function readEventStream(body: ReadableStream<Uint8Array>, onEvent: (event: AiStreamEvent) => void): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parser = createAiEventParser(onEvent);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) parser.push(decoder.decode(value, { stream: true }));
    }
    parser.push(decoder.decode());
    parser.flush();
  } finally {
    reader.releaseLock();
  }
}

/** History from the API, ready to show. */
export const toEntries = (messages: AiChatMessage[]): ChatEntry[] =>
  messages.map((message) => ({ ...message, status: "done", savedId: message.id }));

/** Internal links only: a module button never leaves the app, whatever the server sends. */
export const isInternalHref = (href: unknown): href is string => typeof href === "string" && /^\/(?![/\\])/.test(href);
