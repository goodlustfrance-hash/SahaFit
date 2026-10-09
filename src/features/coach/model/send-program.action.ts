"use server";

import { z } from "zod";
import { UserRole } from "@prisma/client";
import { ProgramSentEmail, type ProgramSentStep } from "@emails/ProgramSentEmail";

import { getServerUrl } from "@/shared/lib/server-url";
import { prisma } from "@/shared/lib/prisma";
import { sendEmail } from "@/shared/lib/mail/sendEmail";
import { inlineImageFromDataUrl } from "@/shared/lib/mail/inline-image";
import { SiteConfig } from "@/shared/config/site-config";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import { SlidingWindowLimiter } from "@/features/fridge/server/fridge-rate-limit";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { notifyProgramSent } from "@/features/coach/server/coach-notifications.server";
import { recordProgramInvitation } from "@/features/coach/model/program-invitations";
import { OBJECTIONABLE_NAME, OBJECTIONABLE_TEXT } from "@/features/coach/model/objectionable-text-messages";
import { findObjectionableText } from "@/features/coach/model/objectionable-text";
import { countStudents, isStudentOf } from "@/features/coach/model/coach-seats";
import { hasBlocked } from "@/features/coach/model/coach-blocks";
import { getAccess } from "@/features/billing/server/access.server";
import { canAddStudent } from "@/features/billing/model/access";

const sendProgramSchema = z.object({
  programId: z.string(),
  email: z.string().email(),
});

const EMAIL_SUBJECT = "Ton coach t'a envoyé un programme SahaFit";

/**
 * Programs sent per coach, and per coach and address, in an hour: each one is an e-mail from SahaFit carrying the
 * coach's own text (name, program title), so a script must not be able to flood an inbox or send in bulk.
 */
const sendsPerCoach = new SlidingWindowLimiter(30);
const sendsPerAddress = new SlidingWindowLimiter(3);

/**
 * A coach shares one of their own programs with a client by e-mail. Coach accounts only: an individual (a client)
 * follows programs, they do not send them.
 * - Nobody is enrolled by the coach: the program waits as an invitation the client accepts or declines in their
 *   programs (program-invitations.ts), with an account already or once they sign up with that address. Following a
 *   coach's program lets that coach receive the member's AI coach alerts: that takes the member's yes.
 * - The client already follows this program: they are only reminded of it by e-mail.
 * - A client who has an account also finds it in their bell (coach-notifications.server.ts): the invitation to answer,
 *   or the program sent again. A send not read yet is moved up rather than repeated.
 * - The e-mail cannot be delivered (e.g. SMTP not configured locally): the invitation is kept all the same, and for an
 *   address without an account the caller gets the link back so the coach can copy/paste it manually.
 * - A member who blocked the coach (coach-blocks.ts) gets nothing: no invitation, no e-mail. The coach is told the same
 *   as for any member, so that the block stays private.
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
  // The e-mail and the invitation carry the program's title and the coach's name: checked here too, for a program saved
  // before the word filter and for a name given at sign-up
  if (ctx.user.role !== UserRole.admin) {
    if (findObjectionableText(program.title)) throw new ActionError(OBJECTIONABLE_TEXT);
    if (findObjectionableText(coachName)) throw new ActionError(OBJECTIONABLE_NAME);
  }
  const programUrl = `${getServerUrl()}/fr/programs/${program.slug}`;
  // The SahaFit logo is in the e-mail's header; the coach's own logo, when they gave one, goes with the e-mail
  const coachLogo = inlineImageFromDataUrl(coach?.coachLogo, "coach-logo");
  const branded = (step: ProgramSentStep) => ({
    react: ProgramSentEmail({ coachName, programTitle: program.title, programUrl, step, coachLogoCid: coachLogo?.cid ?? null }),
    attachments: coachLogo ? [coachLogo] : undefined,
  });

  const email = parsedInput.email.trim();

  const access = await getAccess(ctx.user.id);
  if (access.coachPlan === null) return { status: "locked" as const, reason: "coach_plan" as const, max: 0 };
  if (!(await isStudentOf(ctx.user.id, { email })) && !canAddStudent(access, await countStudents(ctx.user.id))) {
    return { status: "locked" as const, reason: "coach_full" as const, max: access.maxStudents ?? 0 };
  }
  if (!sendsPerCoach.take(ctx.user.id) || !sendsPerAddress.take(`${ctx.user.id}:${email.toLowerCase()}`)) {
    throw new ActionError("RATE_LIMITED");
  }

  const client = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, firstName: true, email: true },
  });

  if (client) {
    const name = client.firstName || client.email;
    if (await hasBlocked(prisma, client.id, ctx.user.id)) return { status: "pending" as const, name };

    const enrolled = await prisma.userProgramEnrollment.findUnique({
      where: { userId_programId: { userId: client.id, programId: program.id } },
      select: { id: true },
    });
    // Kept until the member answers it in their programs, even when the e-mail cannot leave
    if (!enrolled) await recordProgramInvitation(prisma, { email: client.email, programId: program.id, coachId: ctx.user.id });
    const sender = { id: ctx.user.id, firstName: coach?.firstName, lastName: coach?.lastName, name: coach?.name };
    await notifyProgramSent(client.id, sender, program, { enrolled: Boolean(enrolled) });

    try {
      await sendEmail({
        from: SiteConfig.email.from,
        to: client.email,
        subject: EMAIL_SUBJECT,
        text: enrolled
          ? `${coachName} t'a renvoyé le programme "${program.title}" que tu suis. Retrouve-le ici : ${programUrl}`
          : `${coachName} t'a envoyé le programme "${program.title}". Accepte-le pour le commencer : ${programUrl}`,
        ...branded(enrolled ? "open" : "accept"),
      });
    } catch (error) {
      console.error(error);
    }

    return enrolled ? { status: "enrolled" as const, name, url: programUrl } : { status: "pending" as const, name };
  }

  // Kept until somebody signs up with this address and answers it: even when the e-mail cannot leave
  await recordProgramInvitation(prisma, { email, programId: program.id, coachId: ctx.user.id });

  try {
    await sendEmail({
      from: SiteConfig.email.from,
      to: email,
      subject: EMAIL_SUBJECT,
      text:
        `${coachName} t'a envoyé le programme "${program.title}". ` +
        `Crée ton compte SahaFit avec cette adresse e-mail (${email}), puis accepte le programme dans tes programmes. ${programUrl}`,
      ...branded("sign_up"),
    });
    return { status: "invited" as const };
  } catch (error) {
    console.error(error);
    return { status: "no_account" as const, url: programUrl };
  }
});
