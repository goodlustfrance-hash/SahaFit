import { AI_REPORT_LIMITS } from "../model/ai-report";

import type { AiReportSource } from "../model/ai-report";

import { prisma } from "@/shared/lib/prisma";
import { sendEmail } from "@/shared/lib/mail/sendEmail";
import { SiteConfig } from "@/shared/config/site-config";
import { SlidingWindowLimiter } from "@/features/fridge/server/fridge-rate-limit";

/** Reports per member and per hour (a report is an e-mail to the team: a script must not flood the mailbox) */
export const aiReportLimiter = new SlidingWindowLimiter(AI_REPORT_LIMITS.perHour);

const SOURCE_LABELS: Record<AiReportSource, string> = { coach: "Coach IA", chef: "Chef IA" };

/** The text of a coach answer as it was saved, when it is in a conversation of this member (null otherwise). */
export async function findCoachAnswer(userId: string, messageId: string): Promise<string | null> {
  const message = await prisma.aiMessage.findFirst({
    where: { id: messageId, role: "assistant", conversation: { userId } },
    select: { content: true },
  });
  return message ? message.content : null;
}

export interface AiReport {
  userId: string;
  userEmail: string;
  source: AiReportSource;
  messageId?: string;
  excerpt: string;
  reason?: string;
  /** The excerpt is the saved coach answer (true), or the text the app sent, which nothing checks (Chef IA, coach answer without id) */
  saved: boolean;
  date: Date;
}

/** The plain e-mail to the team, in French like the other internal e-mails. */
export function aiReportEmail(report: AiReport): { subject: string; text: string } {
  const excerpt = report.excerpt.trim() || "(réponse sans texte)";
  const cut = excerpt.length > AI_REPORT_LIMITS.excerptMax ? `${excerpt.slice(0, AI_REPORT_LIMITS.excerptMax)}…` : excerpt;
  const date = `${report.date.toLocaleString("fr-FR", { timeZone: "UTC", dateStyle: "short", timeStyle: "medium" })} UTC`;
  const label = SOURCE_LABELS[report.source];
  // Only a coach answer read back from the database is known to be the AI's: any other text is the app's word for it
  const origin = report.saved
    ? ["Contenu signalé (tel qu'enregistré) :"]
    : [
        ...(report.source === "coach"
          ? ["Réponse du coach non rattachée à un message enregistré (arrêtée ou interrompue avant d'être enregistrée)."]
          : []),
        "Contenu signalé (envoyé par l'app, non vérifié) :",
      ];
  return {
    subject: `SahaFit – contenu IA signalé (${label})`,
    text: [
      "Un membre a signalé un contenu généré par l'IA dans SahaFit.",
      "",
      `Source : ${label}`,
      `Membre : ${report.userId} (${report.userEmail})`,
      `Message : ${report.messageId ?? "—"}`,
      `Date : ${date}`,
      `Raison : ${report.reason?.trim() || "(non précisée)"}`,
      "",
      ...origin,
      cut,
    ].join("\n"),
  };
}

/** Sends the report to the contact address (rejects when the e-mail cannot leave: the member is told it failed). */
export async function emailAiReport(report: AiReport): Promise<void> {
  const { subject, text } = aiReportEmail(report);
  await sendEmail({ from: SiteConfig.email.from, to: SiteConfig.email.contact, subject, text });
}
