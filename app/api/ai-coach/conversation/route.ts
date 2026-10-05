import { NextResponse } from "next/server";
import { locales } from "locales/types";

import type { AiConversationState } from "@/features/ai-coach/model/protocol";

import { creditBalance } from "@/features/ai-credits/server/credits.server";
import { messagesAvailable } from "@/features/ai-credits/model/credits";
import { dailyLimitOf } from "@/features/ai-coach/server/limits.server";
import { deleteHistory, hasConsented, loadConversationForChat, messagesUsedToday } from "@/features/ai-coach/server/conversations.server";
import { isCoachAiConfigured } from "@/features/ai-coach/server/chat.server";
import { remainingMessages } from "@/features/ai-coach/model/quota";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/** What the chat shows when it opens: consent, the conversation (latest, or ?id=), and today's allowance. */
export async function GET(request: Request) {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const requested = url.searchParams.get("locale");
  const locale = requested && (locales as readonly string[]).includes(requested) ? requested : (user.locale ?? "fr");
  const [consented, conversation, limit, used, credits] = await Promise.all([
    hasConsented(user.id),
    loadConversationForChat(user.id, url.searchParams.get("id"), locale),
    dailyLimitOf(user.id),
    messagesUsedToday(user.id),
    creditBalance(user.id),
  ]);

  const state: AiConversationState = {
    consented,
    conversationId: conversation.conversationId,
    messages: conversation.messages,
    // Today's messages left, plus those the member's bought credits pay for
    remaining: messagesAvailable(remainingMessages(limit, used), credits),
    dailyLimit: limit,
    configured: isCoachAiConfigured(),
  };
  return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
}

/** "Clear my history": the member's conversations and what the coach remembered. */
export async function DELETE() {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await deleteHistory(user.id);
  return NextResponse.json({ ok: true });
}
