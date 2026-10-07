"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCurrentLocale } from "locales/client";

import { withoutWrittenButtons } from "../model/written-buttons";
import { AI_MESSAGE_MAX_LENGTH } from "../model/protocol";
import { applyToAnswer, errorFromResponse, isChatErrorCode, isRetryable, readEventStream, toEntries } from "./chat-stream";

import type { AiConversationState } from "../model/protocol";
import type { ChatEntry, ChatErrorCode } from "./chat-stream";

const API = "/api/ai-coach";

/** What the page shows: the chat itself only once the coach is configured and the member has accepted its terms. */
export type ChatPhase = "loading" | "load_failed" | "signed_out" | "not_configured" | "consent" | "ready";

export interface ChatFailure {
  code: ChatErrorCode;
  /** The text to send again, when trying again can work. */
  retryText: string | null;
}

let localCount = 0;
const localId = (role: ChatEntry["role"]) => `local-${role}-${Date.now().toString(36)}-${(localCount += 1)}`;

/** Drops the failed question and whatever came after it (a retry sends it again). */
function withoutFailedTail(entries: ChatEntry[]): ChatEntry[] {
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    if (entries[index].role === "user") return entries[index].status === "failed" ? entries.slice(0, index) : entries;
  }
  return entries;
}

/**
 * State and network of the AI coach chat: the conversation (GET), the consent (POST), the streamed answers (POST, NDJSON
 * read as it arrives), Stop, retry, a new conversation and the deletion of the history.
 */
export function useAiCoachChat() {
  const locale = useCurrentLocale();
  const [phase, setPhase] = useState<ChatPhase>("loading");
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [dailyLimit, setDailyLimit] = useState<number | null>(null);
  const [allowancePeriod, setAllowancePeriod] = useState<"once" | "month">("month");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ChatFailure | null>(null);
  const [consentPending, setConsentPending] = useState(false);
  const [consentFailed, setConsentFailed] = useState(false);

  const conversationIdRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  // A message refused for lack of consent: sent as soon as the member accepts
  const afterConsentRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    setPhase("loading");
    try {
      // The locale builds the links and labels of the module buttons of the history
      const response = await fetch(`${API}/conversation?${new URLSearchParams({ locale })}`, { cache: "no-store" });
      if (response.status === 401) return setPhase("signed_out");
      if (!response.ok) return setPhase("load_failed");
      const state = (await response.json()) as AiConversationState;
      conversationIdRef.current = state.conversationId ?? null;
      setMessages(toEntries(Array.isArray(state.messages) ? state.messages : []));
      setRemaining(state.remaining ?? null);
      setDailyLimit(state.dailyLimit ?? null);
      setAllowancePeriod(state.allowancePeriod === "once" ? "once" : "month");
      setFailure(null);
      setPhase(!state.configured ? "not_configured" : state.consented ? "ready" : "consent");
    } catch {
      setPhase("load_failed");
    }
  }, [locale]);

  useEffect(() => {
    void load();
    // Leaving the page stops the answer being read
    return () => abortRef.current?.abort();
  }, [load]);

  /** Sends a message and reads the answer as it streams. Resolves with the error shown, if any. */
  const send = useCallback(
    async (raw: string): Promise<ChatErrorCode | null> => {
      const text = raw.trim();
      if (!text || busyRef.current) return null;
      if (text.length > AI_MESSAGE_MAX_LENGTH) {
        setFailure({ code: "too_long", retryText: null });
        return "too_long";
      }
      busyRef.current = true;
      setBusy(true);
      setFailure(null);

      const createdAt = new Date().toISOString();
      const questionId = localId("user");
      const answerId = localId("assistant");
      setMessages((previous) => [
        ...previous,
        { id: questionId, role: "user", content: text, modules: [], createdAt, status: "done" },
        { id: answerId, role: "assistant", content: "", modules: [], createdAt, status: "waiting" },
      ]);
      const updateAnswer = (update: (entry: ChatEntry) => ChatEntry) =>
        setMessages((previous) => previous.map((entry) => (entry.id === answerId ? update(entry) : entry)));

      const controller = new AbortController();
      abortRef.current = controller;
      // Written from the stream callback: an object, so TypeScript does not narrow it to its initial value
      const outcome: { error: ChatErrorCode | null; done: boolean } = { error: null, done: false };
      try {
        const response = await fetch(`${API}/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, conversationId: conversationIdRef.current, locale }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          outcome.error = errorFromResponse(response.status, await response.json().catch(() => null));
        } else {
          await readEventStream(response.body, (event) => {
            if (outcome.error || outcome.done) return;
            if (event.type === "start") {
              conversationIdRef.current = event.conversationId;
              if (event.remaining !== undefined) setRemaining(event.remaining);
            } else if (event.type === "error") {
              outcome.error = isChatErrorCode(event.code) ? event.code : "unavailable";
              // A failed answer is not counted (the server gives the message back)
              setRemaining((left) => (left === null ? null : left + 1));
            } else {
              if (event.type === "done") outcome.done = true;
              updateAnswer((entry) => applyToAnswer(entry, event));
            }
          });
          // The body ended without "done": the connection was cut on the way
          if (!outcome.done && !outcome.error) outcome.error = "network";
        }
      } catch {
        if (!controller.signal.aborted) outcome.error = "network";
      }

      if (abortRef.current === controller) abortRef.current = null;
      busyRef.current = false;
      setBusy(false);

      if (controller.signal.aborted && !outcome.done) {
        // Stopped by the member: what was already written stays
        updateAnswer((entry) => ({ ...entry, status: "stopped" }));
        return null;
      }
      const code = outcome.error;
      if (!code) return null;

      if (code === "consent_required") {
        afterConsentRef.current = text;
        setMessages((previous) => previous.filter((entry) => entry.id !== questionId && entry.id !== answerId));
        setPhase("consent");
        return code;
      }
      if (code === "too_long" || code === "refused") {
        // Nothing to keep: the text goes back to the field, to be shortened or rephrased
        setMessages((previous) => previous.filter((entry) => entry.id !== questionId && entry.id !== answerId));
      } else {
        // The question stays, marked as not answered, with the part of the answer already received
        setMessages((previous) =>
          previous.flatMap((entry) => {
            if (entry.id === questionId) return [{ ...entry, status: "failed" as const }];
            if (entry.id === answerId) {
              return withoutWrittenButtons(entry.content) || entry.modules.length ? [{ ...entry, status: "failed" as const }] : [];
            }
            return [entry];
          }),
        );
      }
      if (code === "quota") setRemaining(0);
      setFailure({ code, retryText: isRetryable(code) ? text : null });
      return code;
    },
    [locale],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const retry = useCallback(() => {
    const text = failure?.retryText;
    if (!text || busyRef.current) return;
    setMessages(withoutFailedTail);
    void send(text);
  }, [failure, send]);

  const acceptConsent = useCallback(async () => {
    setConsentPending(true);
    setConsentFailed(false);
    try {
      const response = await fetch(`${API}/consent`, { method: "POST" });
      if (response.status === 401) return setPhase("signed_out");
      if (!response.ok) throw new Error(`consent ${response.status}`);
      setPhase("ready");
      const pending = afterConsentRef.current;
      afterConsentRef.current = null;
      if (pending) void send(pending);
    } catch {
      setConsentFailed(true);
    } finally {
      setConsentPending(false);
    }
  }, [send]);

  /** An empty chat: the next message starts a new conversation. */
  const newConversation = useCallback(() => {
    abortRef.current?.abort();
    conversationIdRef.current = null;
    setMessages([]);
    setFailure(null);
  }, []);

  /** Deletes every conversation of the member (rejects on failure, so the confirmation can say it). */
  const clearHistory = useCallback(async () => {
    abortRef.current?.abort();
    const response = await fetch(`${API}/conversation`, { method: "DELETE" });
    if (!response.ok) throw new Error(`delete ${response.status}`);
    newConversation();
  }, [newConversation]);

  return {
    phase,
    messages,
    remaining,
    dailyLimit,
    allowancePeriod,
    busy,
    failure,
    consentPending,
    consentFailed,
    load,
    send,
    stop,
    retry,
    acceptConsent,
    newConversation,
    clearHistory,
  };
}
