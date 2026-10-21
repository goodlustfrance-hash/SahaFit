import { Prisma } from "@prisma/client";

import { withoutWrittenButtons } from "../model/written-buttons";
import { usageDay } from "../model/quota";
import { parseModuleLinks, type AiModuleLink } from "../model/modules";

import type { MessageAllowance } from "../model/quota";
import type { AiChatMessage } from "../model/protocol";
import type { ChatTurn } from "./chat.server";


import { prisma } from "@/shared/lib/prisma";
import { allowanceStart } from "@/features/ai-credits/model/ai-plan";

/** Messages of the conversation sent back to the model with each new message (older ones live in the memory summary) */
const HISTORY_MESSAGES = 16;
/** Messages shown when the chat opens */
const SHOWN_MESSAGES = 60;

/**
 * Date of the consent card's latest disclosure of what the AI provider receives: "our AI provider" (any of the
 * providers listed in the privacy policy) since 2026-10-07, and since 2026-10-21 the country of the connection, sent
 * with each message for its emergency numbers. A member who accepted an earlier card accepts the new one once (the chat
 * shows it again). Move it whenever the provider receives something the card did not list (rewording alone does not).
 * Set to the time the change was pushed for release: never later than the release (an agreement given on the new card
 * before this date would not count), and as close to it as possible (an agreement given on the old card between this
 * date and the release counts).
 */
export const AI_PROVIDER_DISCLOSED_AT = new Date("2026-10-21T18:00:00Z");

export async function hasConsented(userId: string): Promise<boolean> {
  const context = await prisma.aiMemberContext.findUnique({ where: { userId }, select: { consentAt: true } });
  return Boolean(context?.consentAt && context.consentAt >= AI_PROVIDER_DISCLOSED_AT);
}

export async function recordConsent(userId: string): Promise<void> {
  const now = new Date();
  await prisma.aiMemberContext.upsert({ where: { userId }, create: { userId, consentAt: now }, update: { consentAt: now } });
}

/** The column an allowance counts: Premium's messages of the month, or every message for those offered once. */
const counterOf = (allowance: MessageAllowance) => (allowance.period === "month" ? "monthMessages" : "messages");

/**
 * Messages of the days before today counted in the allowance (since the 1st of the month, over the trial's window, or
 * ever for messages offered once): they do not change any more, a message is only given back on its own day.
 */
async function usedBeforeToday(userId: string, allowance: MessageAllowance, now: Date): Promise<number> {
  const since = allowanceStart(allowance.trial ? "trial" : "premium", now, allowance.trialEnd);
  const day = allowance.period === "month" ? { gte: since, lt: usageDay(now) } : { lt: usageDay(now) };
  const { _sum } = await prisma.aiUsageDay.aggregate({ where: { userId, day }, _sum: { messages: true, monthMessages: true } });
  return _sum[counterOf(allowance)] ?? 0;
}

async function usedOn(userId: string, allowance: MessageAllowance, day: Date): Promise<number> {
  const row = await prisma.aiUsageDay.findUnique({ where: { userId_day: { userId, day } }, select: { messages: true, monthMessages: true } });
  return row ? row[counterOf(allowance)] : 0;
}

/**
 * Messages counted against the allowance: Premium's of the month (the free ones sent before do not count in it), or
 * every message so far for messages offered once.
 */
export async function messagesUsed(userId: string, allowance: MessageAllowance, now = new Date()): Promise<number> {
  const [before, today] = await Promise.all([usedBeforeToday(userId, allowance, now), usedOn(userId, allowance, usageDay(now))]);
  return before + today;
}

export interface MessageReservation {
  ok: boolean;
  /** Messages of the allowance used, this one included */
  used: number;
  /** The usage row the message was taken from: a refund goes back to it, even after midnight */
  day: Date;
}

/**
 * Takes one message of the allowance before calling the AI: one conditional UPDATE of today's row, so two messages
 * sent at the same time cannot both take the last one. Today's row may only reach what the days before (of the month,
 * or ever) left. A request still counting on the day before, around midnight, could take one too: the total is read
 * again and this message given back when it went over. `limit` null = not counted against a limit (still recorded).
 */
export async function reserveMessage(userId: string, allowance: MessageAllowance, now = new Date()): Promise<MessageReservation> {
  const day = usageDay(now);
  const limit = allowance.limit;
  const counter = counterOf(allowance);
  // Premium's messages count in every message (statistics, offered allowance) and in those of the month
  const monthly = limit !== null && allowance.period === "month";
  const before = limit !== null ? await usedBeforeToday(userId, allowance, now) : 0;
  const cap = limit === null ? null : limit - before;
  await prisma.aiUsageDay.upsert({ where: { userId_day: { userId, day } }, create: { userId, day }, update: {} });
  let ok = false;
  if (cap === null || cap > 0) {
    const { count } = await prisma.aiUsageDay.updateMany({
      where: { userId, day, ...(cap === null ? {} : { [counter]: { lt: cap } }) },
      data: monthly ? { messages: { increment: 1 }, monthMessages: { increment: 1 } } : { messages: { increment: 1 } },
    });
    ok = count === 1;
  }
  if (ok && limit !== null && (await messagesUsed(userId, allowance, now)) > limit) {
    await refundMessage(userId, allowance, day);
    ok = false;
  }
  return { ok, used: limit === null ? await usedOn(userId, allowance, day) : await messagesUsed(userId, allowance, now), day };
}

/** Gives the message back to the row it was taken from, when the member got no answer at all */
export async function refundMessage(userId: string, allowance: MessageAllowance, day: Date): Promise<void> {
  const monthly = allowance.limit !== null && allowance.period === "month";
  await prisma.aiUsageDay.updateMany({
    where: { userId, day, ...(monthly ? { monthMessages: { gt: 0 } } : { messages: { gt: 0 } }) },
    data: monthly ? { messages: { decrement: 1 }, monthMessages: { decrement: 1 } } : { messages: { decrement: 1 } },
  });
}

export async function recordTokens(userId: string, inputTokens: number, outputTokens: number, now = new Date()): Promise<void> {
  await prisma.aiUsageDay.updateMany({
    where: { userId, day: usageDay(now) },
    data: { inputTokens: { increment: inputTokens }, outputTokens: { increment: outputTokens } },
  });
}

/** The member's conversation to continue, or a new one (a conversation id of someone else is never used). */
export async function resolveConversation(userId: string, conversationId: string | null | undefined, firstMessage: string): Promise<string> {
  if (conversationId) {
    const existing = await prisma.aiConversation.findFirst({ where: { id: conversationId, userId }, select: { id: true } });
    if (existing) return existing.id;
  }
  const title = firstMessage.replace(/\s+/g, " ").trim().slice(0, 80);
  const created = await prisma.aiConversation.create({ data: { userId, title }, select: { id: true } });
  return created.id;
}

export async function saveUserMessage(conversationId: string, content: string) {
  return prisma.aiMessage.create({ data: { conversationId, role: "user", content }, select: { id: true, createdAt: true } });
}

/**
 * Takes back a member's message that got no answer (the model failed): the chat sends it again on retry, and it must
 * not be in the conversation twice. An empty new conversation goes with it.
 */
export async function discardUnansweredMessage(messageId: string, conversationId: string): Promise<void> {
  await prisma.aiMessage.deleteMany({ where: { id: messageId } });
  await prisma.aiConversation.deleteMany({ where: { id: conversationId, messages: { none: {} } } });
}

export async function saveAssistantMessage(
  conversationId: string,
  { content, modules, inputTokens, outputTokens }: { content: string; modules: AiModuleLink[]; inputTokens: number; outputTokens: number },
) {
  const [message] = await prisma.$transaction([
    prisma.aiMessage.create({
      data: {
        conversationId,
        role: "assistant",
        content,
        // Only the module and label are kept: the link is rebuilt in the reader's language
        modules: modules.length ? modules.map(({ module, label }) => ({ module, label })) : undefined,
        inputTokens,
        outputTokens,
      },
      select: { id: true },
    }),
    prisma.aiConversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } }),
  ]);
  return message;
}

/**
 * The last messages as the model reads them: it must start with the member. The buttons shown under an answer go
 * apart (modules), never in its text: the model would copy them as text instead of calling open_module. They are
 * given back to the model as the open_module calls that showed them (chat.server.ts).
 */
export async function loadModelHistory(conversationId: string): Promise<ChatTurn[]> {
  const rows = await prisma.aiMessage.findMany({
    where: { conversationId },
    orderBy: { createdAt: "desc" },
    take: HISTORY_MESSAGES,
    select: { role: true, content: true, modules: true },
  });
  const ordered = rows.reverse();
  while (ordered.length && ordered[0].role !== "user") ordered.shift();
  return ordered.map((row): ChatTurn => {
    if (row.role === "user") return { role: row.role, content: row.content.trim() || "…" };
    const shown = Array.isArray(row.modules)
      ? row.modules
          .map((item) => item as { module?: unknown; label?: unknown })
          .filter((item) => typeof item.module === "string")
          .map((item) => ({ module: item.module as string, label: typeof item.label === "string" ? item.label : (item.module as string) }))
      : [];
    // An answer saved before the fix may still hold a button written as text
    const text = withoutWrittenButtons(row.content) || "…";
    return shown.length ? { role: row.role, content: text, modules: shown } : { role: row.role, content: text };
  });
}

/** The conversation the chat opens on: the one asked for, else the latest. */
export async function loadConversationForChat(userId: string, conversationId: string | null, locale: string) {
  const conversation = await prisma.aiConversation.findFirst({
    where: { userId, ...(conversationId ? { id: conversationId } : {}) },
    orderBy: { updatedAt: "desc" },
    select: { id: true },
  });
  if (!conversation) return { conversationId: null, messages: [] as AiChatMessage[] };
  const rows = await prisma.aiMessage.findMany({
    where: { conversationId: conversation.id },
    orderBy: { createdAt: "desc" },
    take: SHOWN_MESSAGES,
    select: { id: true, role: true, content: true, modules: true, createdAt: true },
  });
  return {
    conversationId: conversation.id,
    messages: rows.reverse().map(
      (row): AiChatMessage => ({
        id: row.id,
        role: row.role,
        content: row.role === "assistant" ? withoutWrittenButtons(row.content) : row.content,
        modules: parseModuleLinks(row.modules, locale),
        createdAt: row.createdAt.toISOString(),
      }),
    ),
  };
}

/**
 * "Clear my history": every conversation and what the coach remembers about the member. The consent stays, and the
 * alerts already sent to the coach stay with the coach (without the link to the deleted conversation).
 */
export async function deleteHistory(userId: string): Promise<void> {
  await prisma.$transaction([
    prisma.aiConversation.deleteMany({ where: { userId } }),
    prisma.aiMemberContext.updateMany({ where: { userId }, data: { summary: null, injuries: Prisma.DbNull, motivation: null } }),
  ]);
}
