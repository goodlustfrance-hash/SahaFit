import { Prisma } from "@prisma/client";

import { usageDay } from "../model/quota";
import { parseModuleLinks, type AiModuleLink } from "../model/modules";

import type Anthropic from "@anthropic-ai/sdk";
import type { AiChatMessage } from "../model/protocol";

import { prisma } from "@/shared/lib/prisma";

/** Messages of the conversation sent back to the model with each new message (older ones live in the memory summary) */
const HISTORY_MESSAGES = 16;
/** Messages shown when the chat opens */
const SHOWN_MESSAGES = 60;

/**
 * The consent card names the AI provider (Anthropic) since this date: a member who accepted the card before it accepts
 * the new one once (the chat shows it again). Never later than the release, or a new consent would not count.
 */
export const AI_PROVIDER_DISCLOSED_AT = new Date("2026-10-02T00:00:00Z");

export async function hasConsented(userId: string): Promise<boolean> {
  const context = await prisma.aiMemberContext.findUnique({ where: { userId }, select: { consentAt: true } });
  return Boolean(context?.consentAt && context.consentAt >= AI_PROVIDER_DISCLOSED_AT);
}

export async function recordConsent(userId: string): Promise<void> {
  const now = new Date();
  await prisma.aiMemberContext.upsert({ where: { userId }, create: { userId, consentAt: now }, update: { consentAt: now } });
}

export async function messagesUsedToday(userId: string, now = new Date()): Promise<number> {
  const row = await prisma.aiUsageDay.findUnique({ where: { userId_day: { userId, day: usageDay(now) } }, select: { messages: true } });
  return row?.messages ?? 0;
}

/**
 * Takes one message of today's allowance before calling Claude: one conditional UPDATE, so two messages sent at the
 * same time cannot both take the last one. `limit` null = not counted against a limit (still recorded).
 */
export async function reserveMessage(userId: string, limit: number | null, now = new Date()): Promise<{ ok: boolean; used: number }> {
  const day = usageDay(now);
  await prisma.aiUsageDay.upsert({ where: { userId_day: { userId, day } }, create: { userId, day }, update: {} });
  const { count } = await prisma.aiUsageDay.updateMany({
    where: { userId, day, ...(limit === null ? {} : { messages: { lt: limit } }) },
    data: { messages: { increment: 1 } },
  });
  return { ok: count === 1, used: await messagesUsedToday(userId, now) };
}

/** Gives the message back when the member got no answer at all */
export async function refundMessage(userId: string, now = new Date()): Promise<void> {
  await prisma.aiUsageDay.updateMany({ where: { userId, day: usageDay(now), messages: { gt: 0 } }, data: { messages: { decrement: 1 } } });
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

/** The last messages as the model reads them: it must start with the member, and knows which buttons it showed. */
export async function loadModelHistory(conversationId: string): Promise<Anthropic.MessageParam[]> {
  const rows = await prisma.aiMessage.findMany({
    where: { conversationId },
    orderBy: { createdAt: "desc" },
    take: HISTORY_MESSAGES,
    select: { role: true, content: true, modules: true },
  });
  const ordered = rows.reverse();
  while (ordered.length && ordered[0].role !== "user") ordered.shift();
  return ordered.map((row) => {
    const shown = Array.isArray(row.modules) ? row.modules.map((item) => (item as { module?: string }).module).filter(Boolean) : [];
    const text = row.content.trim() || "…";
    return {
      role: row.role,
      content: row.role === "assistant" && shown.length ? `${text}\n\n[Buttons shown: ${shown.join(", ")}]` : text,
    };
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
        content: row.content,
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
