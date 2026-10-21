import { z } from "zod";
import { after, NextResponse } from "next/server";
import { locales } from "locales/types";

import { creditBalance, refundCredits, spendCredits } from "@/features/ai-credits/server/credits.server";
import { AI_CREDIT_COST, messagesAvailable } from "@/features/ai-credits/model/credits";
import { loadMemberSnapshot } from "@/features/ai-coach/server/member-context.server";
import { coachBurstLimiter, messageAllowanceOf } from "@/features/ai-coach/server/limits.server";
import {
  discardUnansweredMessage,
  hasConsented,
  loadModelHistory,
  recordTokens,
  refundMessage,
  reserveMessage,
  resolveConversation,
  saveAssistantMessage,
  saveUserMessage,
} from "@/features/ai-coach/server/conversations.server";
import { isCoachAiConfigured, runCoachTurn, CoachAiError } from "@/features/ai-coach/server/chat.server";
import { analyzeLatestMessage } from "@/features/ai-coach/server/analyzer.server";
import { remainingMessages } from "@/features/ai-coach/model/quota";
import { AI_MESSAGE_MAX_LENGTH, encodeAiEvent, type AiErrorCode, type AiStreamEvent } from "@/features/ai-coach/model/protocol";
import { countryFromHeader } from "@/features/ai-coach/model/crisis-lines";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

// The answer streams for a few seconds; the background analysis runs after it within the same budget
export const maxDuration = 60;

const bodySchema = z.object({
  message: z.string(),
  conversationId: z.string().max(64).nullish(),
  locale: z.enum(locales).optional(),
});

const HTTP_STATUS: Record<AiErrorCode, number> = {
  unauthorized: 401,
  consent_required: 403,
  quota: 429,
  too_many: 429,
  too_long: 413,
  not_configured: 503,
  busy: 503,
  refused: 422,
  unavailable: 502,
};

const fail = (code: AiErrorCode) => NextResponse.json({ error: code }, { status: HTTP_STATUS[code] });

/**
 * One message to the AI coach. Answers with an NDJSON stream (see features/ai-coach/model/protocol.ts): the answer
 * streams as it is written, with the module buttons the coach proposes. Everything that can refuse the message does
 * it before the stream starts, with an HTTP status and { error }.
 */
export async function POST(request: Request) {
  const user = await serverAuth();
  if (!user) return fail("unauthorized");

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const message = parsed.success ? parsed.data.message.trim() : "";
  if (!parsed.success || !message) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (message.length > AI_MESSAGE_MAX_LENGTH) return fail("too_long");
  const locale = parsed.data.locale ?? (user.locale && (locales as readonly string[]).includes(user.locale) ? user.locale : "fr");

  if (!(await isCoachAiConfigured())) return fail("not_configured");
  if (!(await hasConsented(user.id))) return fail("consent_required");
  if (!coachBurstLimiter.take(user.id)) return fail("too_many");

  const allowance = await messageAllowanceOf(user.id);
  const reservation = await reserveMessage(user.id, allowance);
  // Offered or daily messages used up: a bought credit pays for this one, when the member has some
  const paidWithCredit = !reservation.ok && (await spendCredits(user.id, AI_CREDIT_COST.coachMessage));
  if (!reservation.ok && !paidWithCredit) return fail("quota");
  // What the member got nothing for is given back where it came from
  const giveBack = () =>
    paidWithCredit ? refundCredits(user.id, AI_CREDIT_COST.coachMessage) : refundMessage(user.id, allowance, reservation.day);

  // A failure from here to the stream gives the message back and takes the question out again
  let saved: { conversationId: string; questionId: string } | null = null;
  let setup: { credits: number; history: Awaited<ReturnType<typeof loadModelHistory>>; member: Awaited<ReturnType<typeof loadMemberSnapshot>> };
  try {
    const credits = await creditBalance(user.id);
    const conversationId = await resolveConversation(user.id, parsed.data.conversationId, message);
    const question = await saveUserMessage(conversationId, message);
    saved = { conversationId, questionId: question.id };
    const [history, member] = await Promise.all([loadModelHistory(conversationId), loadMemberSnapshot(user.id, locale)]);
    setup = { credits, history, member };
  } catch (error) {
    console.error("[ai-coach] message not prepared", error instanceof Error ? error.message : error);
    await giveBack().catch(() => undefined);
    if (saved) await discardUnansweredMessage(saved.questionId, saved.conversationId).catch(() => undefined);
    return fail("unavailable");
  }
  const { conversationId, questionId } = saved;
  const { credits, history } = setup;
  // The emergency numbers of the country the message comes from (Vercel's geolocation): read here, never stored
  const member = { ...setup.member, country: countryFromHeader(request.headers.get("x-vercel-ip-country")) };

  // Once the answer is saved: alerts for the coach/admins and the coach's memory of the member. Not for a message that
  // got no answer: it is taken back, and the member will send it again. Decided when the stream ends, not when the
  // connection closes: a member who taps Stop or leaves closes it before the partial answer is saved.
  let answered = false;
  let settle: (answered: boolean) => void = () => undefined;
  const settled = new Promise<boolean>((resolve) => (settle = resolve));
  after(async () => {
    if (await settled) await analyzeLatestMessage({ userId: user.id, conversationId, locale });
  });

  // Stopped by the member (Stop button, page closed): the model call stops too, what was written is kept
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort(), { once: true });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder();
      const emit = (event: AiStreamEvent) => {
        if (abort.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(encodeAiEvent(event)));
        } catch {
          // The reader is gone: nothing left to write to
        }
      };

      emit({ type: "start", conversationId, remaining: messagesAvailable(remainingMessages(allowance.limit, reservation.used), credits) });
      try {
        const result = await runCoachTurn({ userId: user.id, locale, member, history, signal: abort.signal, emit });
        if (result.text.trim() || result.modules.length) {
          const answer = await saveAssistantMessage(conversationId, {
            content: result.text.trim(),
            modules: result.modules,
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
          });
          answered = true;
          emit({ type: "done", messageId: answer.id });
        } else {
          await giveBack();
          await discardUnansweredMessage(questionId, conversationId);
          emit({ type: "error", code: "unavailable" });
        }
        // Statistics only: a failure here never takes the answer back
        await recordTokens(user.id, result.inputTokens, result.outputTokens, reservation.day).catch((error) =>
          console.error("[ai-coach] tokens not counted", error instanceof Error ? error.message : error),
        );
      } catch (error) {
        const code = error instanceof CoachAiError ? error.code : "unavailable";
        console.error(`[ai-coach] answer failed (${code})`, error instanceof Error ? error.message : error);
        // An answer already saved and shown stays, and stays counted
        if (!answered) {
          await giveBack().catch(() => undefined);
          await discardUnansweredMessage(questionId, conversationId).catch(() => undefined);
          emit({ type: "error", code });
        }
      } finally {
        settle(answered);
        try {
          controller.close();
        } catch {
          // Already closed by a cancelled reader
        }
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      // Proxies must pass each line on at once
      "X-Accel-Buffering": "no",
    },
  });
}
