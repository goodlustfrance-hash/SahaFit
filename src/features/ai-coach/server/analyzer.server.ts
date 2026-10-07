import {
  analysisSchema,
  audienceFor,
  clip,
  higherSeverity,
  isRepeatOf,
  normalizeSeverity,
  parseInjuries,
  shouldNotify,
  type AiAnalysis,
} from "../model/signals";
import { ANALYST_SYSTEM_PROMPT, languageName } from "../model/prompts";
import { coachesOf, SIGNAL_KIND_LABELS_FR } from "./signals.server";
import { isCoachAiConfigured } from "./chat.server";

import type { AiSignalAudience, AiSignalKind, AiSignalSeverity, Prisma } from "@prisma/client";

import { getServerUrl } from "@/shared/lib/server-url";
import { prisma } from "@/shared/lib/prisma";
import { sendEmail } from "@/shared/lib/mail/sendEmail";
import { SiteConfig } from "@/shared/config/site-config";
import { sendPushToUsers } from "@/features/push/server/push.server";
import { signalKindLabel } from "@/features/coach-alerts/i18n/labels";
import { generateJson } from "@/features/ai-providers/server/structured.server";
import { AiProviderError } from "@/features/ai-providers/model/ai-provider-error";

/**
 * Background analysis of the member's latest message (run with after(), once the answer is sent): alerts for the
 * coach/admins and the coach's memory of the member. Same AI keys as the chat, structured answer validated against
 * analysisSchema. It never throws: a failed analysis only costs one alert.
 */
const CONTEXT_MESSAGES = 6;
/** Per key, then the whole chain: a key that hangs leaves time for the next one */
const TIMEOUT_MS = 15_000;
const CHAIN_MS = 30_000;

export async function analyzeLatestMessage({ userId, conversationId, locale }: { userId: string; conversationId: string; locale: string }) {
  try {
    if (!(await isCoachAiConfigured())) return;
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

    const { data: analysis } = await generateJson({
      purpose: "coach analysis",
      system: ANALYST_SYSTEM_PROMPT,
      text: content,
      schema: analysisSchema,
      maxTokens: 2000,
      timeoutMs: TIMEOUT_MS,
      // The analysis runs after the answer, within the same function time limit
      deadline: Date.now() + CHAIN_MS,
    });
    // The member cleared their history while the model was reading it: nothing of it is written back
    if ((await prisma.aiConversation.count({ where: { id: conversationId, userId } })) === 0) return;

    await applyMemory(userId, analysis.memory);
    for (const signal of analysis.signals.slice(0, 3)) {
      await recordSignal({ userId, conversationId, ...signal });
    }
  } catch (error) {
    if (error instanceof AiProviderError && error.reason === "refused") return;
    console.error("[ai-coach] analysis failed", error instanceof AiProviderError ? `${error.reason} ${error.status ?? ""} ${error.message}` : error);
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
 * a row makes one alert that comes back, not three). It is e-mailed and notified when it appears or gets worse, unless
 * it is only information.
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
    if (escalated && shouldNotify(nextSeverity)) {
      await emailSignal({ userId, kind, severity: nextSeverity, audience, summary, excerpt });
      await pushSignal({ signalId: latest.id, userId, kind, severity: nextSeverity, audience, summary });
    }
    return;
  }

  const created = await prisma.aiSignal.create({
    data: { userId, conversationId, kind, severity, audience, summary: clip(summary, 500), excerpt: clip(excerpt, 300) },
    select: { id: true },
  });
  if (shouldNotify(severity)) {
    await emailSignal({ userId, kind, severity, audience, summary, excerpt });
    await pushSignal({ signalId: created.id, userId, kind, severity, audience, summary });
  }
}

/**
 * The phone notification of an alert: every admin, and the member's coaches unless it is for the SahaFit team only.
 * Titled in each recipient's language; one notification per alert (a repeat replaces it on the phone).
 */
async function pushSignal({
  signalId,
  userId,
  kind,
  severity,
  audience,
  summary,
}: {
  signalId: string;
  userId: string;
  kind: AiSignalKind;
  severity: AiSignalSeverity;
  audience: AiSignalAudience;
  summary: string;
}) {
  try {
    const [member, admins, coaches] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { email: true, firstName: true, lastName: true, name: true } }),
      prisma.user.findMany({ where: { role: "admin", id: { not: userId } }, select: { id: true, locale: true } }),
      audience === "coach_and_admin" ? coachesOf(userId) : Promise.resolve([]),
    ]);
    if (!member) return;
    const memberName = `${member.firstName} ${member.lastName}`.trim() || member.name || member.email;
    // An admin who also coaches the member gets the admin page (it has every alert)
    const recipients = new Map<string, { locale: string | null; url: string }>();
    for (const coach of coaches) recipients.set(coach.id, { locale: coach.locale, url: "/coach/alerts" });
    for (const admin of admins) recipients.set(admin.id, { locale: admin.locale, url: "/admin/ai-signals" });

    await Promise.all(
      [...recipients].map(([recipientId, { locale, url }]) =>
        sendPushToUsers([recipientId], {
          title: `${severity === "urgent" ? "⚠️ " : ""}${signalKindLabel(locale, kind)} · ${memberName}`,
          body: summary,
          url,
          tag: `signal-${signalId}`,
        }),
      ),
    );
  } catch (error) {
    console.error("[ai-coach] alert notification failed", error);
  }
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
