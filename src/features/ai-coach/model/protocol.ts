import type { AiModuleLink } from "./modules";

/**
 * What POST /api/ai-coach/chat streams back: one JSON event per line (NDJSON). Plain lines survive every proxy and
 * are read with fetch() in the PWA and in the mobile app alike.
 */
export type AiErrorCode =
  | "unauthorized"
  | "consent_required"
  | "quota"
  | "too_many"
  | "too_long"
  | "not_configured"
  | "busy"
  | "refused"
  | "unavailable";

export type AiStreamEvent =
  /** The conversation the message was saved in, and the messages left today (null: no limit) */
  | { type: "start"; conversationId: string; remaining: number | null }
  /** A piece of the coach's answer */
  | { type: "text"; delta: string }
  /** A button to a SahaFit module, proposed by the coach */
  | { type: "module"; link: AiModuleLink }
  | { type: "done"; messageId: string }
  | { type: "error"; code: AiErrorCode };

export function encodeAiEvent(event: AiStreamEvent): string {
  return `${JSON.stringify(event)}\n`;
}

/** Line reader for the stream: chunks may cut a line anywhere, even inside a multi-byte character (decoded upstream). */
export function createAiEventParser(onEvent: (event: AiStreamEvent) => void) {
  let buffer = "";
  const emit = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const event = JSON.parse(trimmed) as AiStreamEvent;
      if (event && typeof event === "object" && typeof event.type === "string") onEvent(event);
    } catch {
      // A broken line is skipped: the rest of the answer still shows
    }
  };
  return {
    push(chunk: string) {
      buffer += chunk;
      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        emit(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
      }
    },
    flush() {
      emit(buffer);
      buffer = "";
    },
  };
}

/** A message of the conversation as the chat shows it (history and live answer). */
export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  modules: AiModuleLink[];
  createdAt: string;
}

/** GET /api/ai-coach/conversation */
export interface AiConversationState {
  consented: boolean;
  conversationId: string | null;
  messages: AiChatMessage[];
  /** Messages left (offered or today's, plus the credits'), null when there is no limit (admins) */
  remaining: number | null;
  /** The allowance's number of messages: offered once with a free account, or each month with Premium */
  dailyLimit: number | null;
  allowancePeriod?: "once" | "month";
  configured: boolean;
}

export const AI_MESSAGE_MAX_LENGTH = 2000;
