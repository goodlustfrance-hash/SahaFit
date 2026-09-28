"use server";

import { z } from "zod";
import { ProgramSentEmail } from "@emails/ProgramSentEmail";

import { getServerUrl } from "@/shared/lib/server-url";
import { prisma } from "@/shared/lib/prisma";
import { sendEmail } from "@/shared/lib/mail/sendEmail";
import { inlineImageFromDataUrl } from "@/shared/lib/mail/inline-image";
import { SiteConfig } from "@/shared/config/site-config";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { recordProgramInvitation } from "@/features/coach/model/program-invitations";
import { countStudents, isStudentOf } from "@/features/coach/model/coach-seats";
import { getAccess } from "@/features/billing/server/access.server";
import { canAddStudent } from "@/features/billing/model/access";

const sendProgramSchema = z.object({
  programId: z.string(),
  email: z.string().email(),
});

const EMAIL_SUBJECT = "Ton coach t'a envoyé un programme SahaFit";

/**
 * A coach shares one of their own programs with a client by e-mail. Coach accounts only: an individual (a client)
 * follows programs, they do not send them.
 * - The client already has an account: they are enrolled right away and notified by e-mail.
 * - No account exists yet for that address: the invitation is kept, and the client who signs up with that address
 *   finds the program in their programs (program-invitations.ts).
 * - The e-mail cannot be delivered (e.g. SMTP not configured locally): the caller gets the link
 *   back so the coach can copy/paste it manually. An enrolled client always keeps their enrollment
 *   even if the notification e-mail fails to send.
 * - Sending is part of the coach plans, and a new student needs a free seat in the plan (5, 30 or unlimited): the
 *   caller gets "locked" otherwise (a student already followed can always receive another program).
 */
export const sendProgramToClientAction = authenticatedActionClient.schema(sendProgramSchema).action(async ({ parsedInput, ctx }) => {
  const program = await prisma.program.findFirst({
    where: { id: parsedInput.programId, ownerId: ctx.user.id },
    select: { id: true, slug: true, title: true },
  });
  if (!program) throw new ActionError("NOT_FOUND");

  const coach = await prisma.user.findUnique({
    where: { id: ctx.user.id },
    select: { firstName: true, lastName: true, name: true, coachLogo: true, onboardingPreferences: true },
  });
  if (parseFitnessProfile(coach?.onboardingPreferences).accountType !== "coach") throw new ActionError("NOT_A_COACH");
  const coachName = [coach?.firstName, coach?.lastName].filter(Boolean).join(" ").trim() || coach?.name || "Ton coach";
  const programUrl = `${getServerUrl()}/fr/programs/${program.slug}`;
  // The SahaFit logo is in the e-mail's header; the coach's own logo, when they gave one, goes with the e-mail
  const coachLogo = inlineImageFromDataUrl(coach?.coachLogo, "coach-logo");
  const branded = (hasAccount: boolean) => ({
    react: ProgramSentEmail({ coachName, programTitle: program.title, programUrl, hasAccount, coachLogoCid: coachLogo?.cid ?? null }),
    attachments: coachLogo ? [coachLogo] : undefined,
  });

  const email = parsedInput.email.trim();

  const access = await getAccess(ctx.user.id);
  if (access.coachPlan === null) return { status: "locked" as const, reason: "coach_plan" as const, max: 0 };
  if (!(await isStudentOf(ctx.user.id, { email })) && !canAddStudent(access, await countStudents(ctx.user.id))) {
    return { status: "locked" as const, reason: "coach_full" as const, max: access.maxStudents ?? 0 };
  }

  const client = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, firstName: true, email: true },
  });

  if (client) {
    await prisma.userProgramEnrollment.upsert({
      where: { userId_programId: { userId: client.id, programId: program.id } },
      update: {},
      create: { userId: client.id, programId: program.id },
    });

    try {
      await sendEmail({
        from: SiteConfig.email.from,
        to: client.email,
        subject: EMAIL_SUBJECT,
        text: `${coachName} t'a envoyé le programme "${program.title}". Retrouve-le ici : ${programUrl}`,
        ...branded(true),
      });
    } catch (error) {
      console.error(error);
    }

    return { status: "enrolled" as const, name: client.firstName || client.email, url: programUrl };
  }

  // Kept until somebody signs up with this address (then they are enrolled): even when the e-mail cannot leave
  await recordProgramInvitation(prisma, { email, programId: program.id, coachId: ctx.user.id });

  try {
    await sendEmail({
      from: SiteConfig.email.from,
      to: email,
      subject: EMAIL_SUBJECT,
      text:
        `${coachName} t'a envoyé le programme "${program.title}". ` +
        `Crée ton compte SahaFit avec cette adresse e-mail (${email}) : le programme sera dans tes programmes. ${programUrl}`,
      ...branded(false),
    });
    return { status: "invited" as const };
  } catch (error) {
    console.error(error);
    return { status: "no_account" as const, url: programUrl };
  }
});
