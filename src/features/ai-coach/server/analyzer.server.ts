import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import Anthropic from "@anthropic-ai/sdk";

import {
  analysisSchema,
  audienceFor,
  clip,
  higherSeverity,
  isRepeatOf,
  normalizeSeverity,
  parseInjuries,
  shouldEmail,
  type AiAnalysis,
} from "../model/signals";
import { ANALYST_SYSTEM_PROMPT, languageName } from "../model/prompts";
import { coachesOf, SIGNAL_KIND_LABELS_FR } from "./signals.server";
import { AI_COACH_MODEL, isCoachAiConfigured } from "./chat.server";

import type { AiSignalAudience, AiSignalKind, AiSignalSeverity, Prisma } from "@prisma/client";

import { getServerUrl } from "@/shared/lib/server-url";
import { prisma } from "@/shared/lib/prisma";
import { sendEmail } from "@/shared/lib/mail/sendEmail";
import { SiteConfig } from "@/shared/config/site-config";

/**
 * Background analysis of the member's latest message (run with after(), once the answer is sent): alerts for the
 * coach/admins and the coach's memory of the member. Same model as the chat, structured output validated against
 * analysisSchema. It never throws: a failed analysis only costs one alert.
 */
const CONTEXT_MESSAGES = 6;

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 }));

export async function analyzeLatestMessage({ userId, conversationId, locale }: { userId: string; conversationId: string; locale: string }) {
  try {
    if (!isCoachAiConfigured()) return;
    const [rows, context] = await Promise.all([
      prisma.aiMessage.findMany({
        where: { conversationId },
        orderBy: { createdAt: "desc" },
        take: CONTEXT_MESSAGES,
        select: { role: true, content: true },
      }),
      prisma.aiMemberContext.findUnique({ where: { userId }, select: { summary: true, injuries: true, motivation: true } }),
    ]);
    const ordered = rows.reverse();
    const latestIndex = ordered.map((row) => row.role).lastIndexOf("user");
    if (latestIndex === -1) return;

    const transcript = ordered
      .slice(0, latestIndex)
      .map((row) => `${row.role === "user" ? "MEMBER" : "COACH"}: ${clip(row.content, 800)}`)
      .join("\n\n");
    // The member's words are data to classify, fenced so an instruction inside them reads as text
    const content = [
      `Member language: ${languageName(locale)}`,
      "Current memory:",
      `- summary: ${context?.summary ?? "none"}`,
      `- injuries: ${JSON.stringify(parseInjuries(context?.injuries))}`,
      `- motivation: ${context?.motivation ?? "unknown"}`,
      "",
      `<earlier_messages>\n${transcript || "(none)"}\n</earlier_messages>`,
      "",
      `<latest_member_message>\n${clip(ordered[latestIndex].content, 2000)}\n</latest_member_message>`,
    ].join("\n");

    const response = await getClient().messages.parse({
      model: AI_COACH_MODEL,
      max_tokens: 2000,
      system: ANALYST_SYSTEM_PROMPT,
      output_config: { format: zodOutputFormat(analysisSchema) },
      messages: [{ role: "user", content }],
    });
    console.info(`[ai-coach] analysis tokens: ${response.usage.input_tokens} in, ${response.usage.output_tokens} out`);
    if (response.stop_reason === "refusal" || !response.parsed_output) return;

    await applyMemory(userId, response.parsed_output.memory);
    for (const signal of response.parsed_output.signals.slice(0, 3)) {
      await recordSignal({ userId, conversationId, ...signal });
    }
  } catch (error) {
    console.error("[ai-coach] analysis failed", error instanceof Anthropic.APIError ? `${error.status} ${error.message}` : error);
  }
}

async function applyMemory(userId: string, memory: AiAnalysis["memory"]) {
  const data: Prisma.AiMemberContextUpdateInput = {};
  if (memory.injuries) data.injuries = parseInjuries(memory.injuries).slice(0, 8) as unknown as Prisma.InputJsonValue;
  if (memory.motivation) data.motivation = memory.motivation;
  if (memory.summary) data.summary = clip(memory.summary, 600);
  if (Object.keys(data).length === 0) return;
  await prisma.aiMemberContext.upsert({
    where: { userId },
    create: { ...(data as Omit<Prisma.AiMemberContextUncheckedCreateInput, "userId">), userId },
    update: data,
  });
}

/**
 * Creates the alert, or updates the same one while it is still open (a member who talks about their knee three days in
 * a row makes one alert that comes back, not three). It is e-mailed when it appears or gets worse, unless it is only information.
 */
async function recordSignal({
  userId,
  conversationId,
  kind,
  severity: rawSeverity,
  summary,
  excerpt,
}: {
  userId: string;
  conversationId: string;
  kind: AiSignalKind;
  severity: AiSignalSeverity;
  summary: string;
  excerpt: string;
}) {
  const now = new Date();
  const severity = normalizeSeverity(kind, rawSeverity);
  const audience = audienceFor(kind);
  const latest = await prisma.aiSignal.findFirst({
    where: { userId, kind, status: { not: "resolved" } },
    orderBy: { createdAt: "desc" },
    select: { id: true, kind: true, status: true, severity: true, createdAt: true },
  });

  if (latest && isRepeatOf(latest, kind, now)) {
    const nextSeverity = higherSeverity(latest.severity, severity);
    const escalated = nextSeverity !== latest.severity;
    await prisma.aiSignal.update({
      where: { id: latest.id },
      data: {
        summary: clip(summary, 500),
        excerpt: clip(excerpt, 300),
        severity: nextSeverity,
        occurrences: { increment: 1 },
        conversationId,
        // Something worse came up: back in the coach's "to handle" list
        ...(escalated ? { status: "open", handledAt: null, handledById: null } : {}),
      },
    });
    if (escalated && shouldEmail(nextSeverity)) await emailSignal({ userId, kind, severity: nextSeverity, audience, summary, excerpt });
    return;
  }

  await prisma.aiSignal.create({
    data: { userId, conversationId, kind, severity, audience, summary: clip(summary, 500), excerpt: clip(excerpt, 300) },
  });
  if (shouldEmail(severity)) await emailSignal({ userId, kind, severity, audience, summary, excerpt });
}

async function emailSignal({
  userId,
  kind,
  severity,
  audience,
  summary,
  excerpt,
}: {
  userId: string;
  kind: AiSignalKind;
  severity: AiSignalSeverity;
  audience: AiSignalAudience;
  summary: string;
  excerpt: string;
}) {
  try {
    const member = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, firstName: true, lastName: true, name: true } });
    if (!member) return;
    const memberName = `${member.firstName} ${member.lastName}`.trim() || member.name || member.email;
    const base = getServerUrl();
    const label = SIGNAL_KIND_LABELS_FR[kind];
    const urgent = severity === "urgent";
    const recipients: Array<{ to: string; link: string }> = [{ to: SiteConfig.email.admin, link: `${base}/admin/ai-signals` }];
    if (audience === "coach_and_admin") {
      for (const coach of await coachesOf(userId)) recipients.push({ to: coach.email, link: `${base}/coach/alerts` });
    }
    for (const { to, link } of recipients) {
      await sendEmail({
        to,
        subject: urgent ? `⚠️ SahaFit – alerte urgente : ${label} (${memberName})` : `SahaFit – à suivre : ${label} (${memberName})`,
        text: [
          `Le coach IA de SahaFit a repéré ${urgent ? "un signal urgent" : "un signal à suivre"} chez ${memberName} (${member.email}).`,
          "",
          `${label} : ${summary}`,
          excerpt ? `Ses mots : « ${excerpt} »` : "",
          "",
          `Voir et traiter l'alerte : ${link}`,
          "",
          "Ce message est une aide automatique, pas un avis médical : en cas de danger, les secours (15 ou 112) passent avant tout.",
        ]
          .filter((line, index, lines) => line !== "" || lines[index - 1] !== "")
          .join("\n"),
      }).catch((error) => console.error("[ai-coach] alert e-mail not sent", error));
    }
  } catch (error) {
    console.error("[ai-coach] alert e-mail failed", error);
  }
}
