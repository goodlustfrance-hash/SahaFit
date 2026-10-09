import { getServerUrl } from "@/shared/lib/server-url";
import { prisma } from "@/shared/lib/prisma";
import { sendEmail } from "@/shared/lib/mail/sendEmail";
import { SiteConfig } from "@/shared/config/site-config";
import { SlidingWindowLimiter } from "@/features/fridge/server/fridge-rate-limit";

/**
 * "Report" on a coach's program (Google Play policy on user-generated content): a member flags a program a coach sent
 * or shared, with an optional reason. The report is e-mailed to the SahaFit contact address with the links the admin
 * needs (the coach's admin page, where they can be banned), and every admin also finds it in their bell
 * (coach-notifications.server.ts): the notification goes with the member's account, the coach's or the program.
 */

export const COACH_REPORT_REASON_MAX = 500;

/** Reports per member and per hour (each one is an e-mail to the team: a script must not flood the mailbox) */
export const coachReportLimiter = new SlidingWindowLimiter(10);

export interface ReportedProgram {
  id: string;
  slug: string;
  title: string;
  coach: { id: string; email: string; name: string };
}

/** A program made by another account than the member's (a coach's), or null. */
export async function findReportedProgram(programId: string, memberId: string): Promise<ReportedProgram | null> {
  const program = await prisma.program.findFirst({
    where: { id: programId, ownerId: { not: null } },
    select: {
      id: true,
      slug: true,
      title: true,
      owner: { select: { id: true, email: true, firstName: true, lastName: true, name: true } },
    },
  });
  if (!program?.owner || program.owner.id === memberId) return null;
  const { owner } = program;
  return {
    id: program.id,
    slug: program.slug,
    title: program.title,
    coach: { id: owner.id, email: owner.email, name: `${owner.firstName} ${owner.lastName}`.trim() || owner.name },
  };
}

export interface CoachReport {
  member: { id: string; email: string };
  program: ReportedProgram;
  reason?: string;
  date: Date;
}

/** The plain e-mail to the team, in French like the other internal e-mails. */
export function coachReportEmail(report: CoachReport, serverUrl = getServerUrl()): { subject: string; text: string } {
  const { member, program } = report;
  const date = `${report.date.toLocaleString("fr-FR", { timeZone: "UTC", dateStyle: "short", timeStyle: "medium" })} UTC`;
  return {
    subject: `SahaFit – programme de coach signalé (${program.coach.name})`,
    text: [
      "Un membre a signalé le programme d'un coach dans SahaFit.",
      "",
      `Programme : ${program.title}`,
      `Lien : ${serverUrl}/fr/programs/${program.slug}`,
      `Gérer le programme (le passer en brouillon) : ${serverUrl}/fr/admin/programs/${program.id}/edit`,
      `Coach : ${program.coach.name} (${program.coach.email})`,
      `Fiche admin du coach (pour le bannir) : ${serverUrl}/fr/admin/users/${program.coach.id}`,
      `Membre : ${member.id} (${member.email})`,
      `Date : ${date}`,
      `Raison : ${report.reason?.trim() || "(non précisée)"}`,
    ].join("\n"),
  };
}

/** Sends the report to the contact address (rejects when the e-mail cannot leave: the member is told it failed). */
export async function emailCoachReport(report: CoachReport): Promise<void> {
  const { subject, text } = coachReportEmail(report);
  await sendEmail({ from: SiteConfig.email.from, to: SiteConfig.email.contact, subject, text });
}
