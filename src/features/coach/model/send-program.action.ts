"use server";

import { z } from "zod";
import { ProgramSentEmail } from "@emails/ProgramSentEmail";

import { getServerUrl } from "@/shared/lib/server-url";
import { prisma } from "@/shared/lib/prisma";
import { sendEmail } from "@/shared/lib/mail/sendEmail";
import { inlineImageFromDataUrl } from "@/shared/lib/mail/inline-image";
import { SiteConfig } from "@/shared/config/site-config";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";

const sendProgramSchema = z.object({
  programId: z.string(),
  email: z.string().email(),
});

const EMAIL_SUBJECT = "Ton coach t'a envoyé un programme SahaFit";

/**
 * A coach shares one of their own programs with a client by e-mail.
 * - The client already has an account: they are enrolled right away and notified by e-mail.
 * - No account exists yet for that address: we just send the link, the client enrolls themselves
 *   by opening it once they sign up.
 * - The e-mail cannot be delivered (e.g. SMTP not configured locally): the caller gets the link
 *   back so the coach can copy/paste it manually. An enrolled client always keeps their enrollment
 *   even if the notification e-mail fails to send.
 */
export const sendProgramToClientAction = authenticatedActionClient.schema(sendProgramSchema).action(async ({ parsedInput, ctx }) => {
  const program = await prisma.program.findFirst({
    where: { id: parsedInput.programId, ownerId: ctx.user.id },
    select: { id: true, slug: true, title: true },
  });
  if (!program) throw new ActionError("NOT_FOUND");

  const coach = await prisma.user.findUnique({
    where: { id: ctx.user.id },
    select: { firstName: true, lastName: true, name: true, coachLogo: true },
  });
  const coachName = [coach?.firstName, coach?.lastName].filter(Boolean).join(" ").trim() || coach?.name || "Ton coach";
  const programUrl = `${getServerUrl()}/fr/programs/${program.slug}`;
  // The SahaFit logo is in the e-mail's header; the coach's own logo, when they gave one, goes with the e-mail
  const coachLogo = inlineImageFromDataUrl(coach?.coachLogo, "coach-logo");
  const branded = (hasAccount: boolean) => ({
    react: ProgramSentEmail({ coachName, programTitle: program.title, programUrl, hasAccount, coachLogoCid: coachLogo?.cid ?? null }),
    attachments: coachLogo ? [coachLogo] : undefined,
  });

  const email = parsedInput.email.trim();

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

  try {
    await sendEmail({
      from: SiteConfig.email.from,
      to: email,
      subject: EMAIL_SUBJECT,
      text: `${coachName} t'a envoyé le programme "${program.title}". Crée ton compte SahaFit puis ouvre ce lien pour le retrouver : ${programUrl}`,
      ...branded(false),
    });
    return { status: "invited" as const };
  } catch (error) {
    console.error(error);
    return { status: "no_account" as const, url: programUrl };
  }
});
