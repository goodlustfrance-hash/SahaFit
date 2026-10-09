"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";

import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import { notifyInvitationAnswered } from "@/features/coach/server/coach-notifications.server";
import { acceptProgramInvitation, declineProgramInvitation } from "@/features/coach/model/program-invitations";

const answerSchema = z.object({ invitationId: z.string().min(1) });

const refreshPrograms = () => {
  revalidatePath("/[locale]/programs", "page");
  revalidatePath("/[locale]/programs/[slug]", "page");
};

/**
 * The member accepts a coach's invitation: they follow the program, and that coach becomes their coach. The coach is
 * told in their bell (once: a second tap finds the invitation gone).
 */
export const acceptProgramInvitationAction = authenticatedActionClient.schema(answerSchema).action(async ({ parsedInput, ctx }) => {
  const result = await acceptProgramInvitation(prisma, { id: ctx.user.id, email: ctx.user.email }, parsedInput.invitationId);
  if (result.status === "not_found") throw new ActionError("NOT_FOUND");
  refreshPrograms();
  if (result.answered) await notifyInvitationAnswered(ctx.user, "accepted", result.answered);
  return { accepted: true };
});

/** The member declines a coach's invitation: it is forgotten, they are not enrolled, and the coach is told in their bell. */
export const declineProgramInvitationAction = authenticatedActionClient.schema(answerSchema).action(async ({ parsedInput, ctx }) => {
  const declined = await declineProgramInvitation(prisma, { id: ctx.user.id, email: ctx.user.email }, parsedInput.invitationId);
  if (!declined) throw new ActionError("NOT_FOUND");
  refreshPrograms();
  await notifyInvitationAnswered(ctx.user, "declined", declined);
  return { declined: true };
});
