"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";

import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import { acceptProgramInvitation, declineProgramInvitation } from "@/features/coach/model/program-invitations";

const answerSchema = z.object({ invitationId: z.string().min(1) });

const refreshPrograms = () => {
  revalidatePath("/[locale]/programs", "page");
  revalidatePath("/[locale]/programs/[slug]", "page");
};

/** The member accepts a coach's invitation: they follow the program, and that coach becomes their coach. */
export const acceptProgramInvitationAction = authenticatedActionClient.schema(answerSchema).action(async ({ parsedInput, ctx }) => {
  const result = await acceptProgramInvitation(prisma, { id: ctx.user.id, email: ctx.user.email }, parsedInput.invitationId);
  if (result.status === "not_found") throw new ActionError("NOT_FOUND");
  refreshPrograms();
  return { accepted: true };
});

/** The member declines a coach's invitation: it is forgotten, and they are not enrolled. */
export const declineProgramInvitationAction = authenticatedActionClient.schema(answerSchema).action(async ({ parsedInput, ctx }) => {
  if (!(await declineProgramInvitation(prisma, { id: ctx.user.id, email: ctx.user.email }, parsedInput.invitationId))) {
    throw new ActionError("NOT_FOUND");
  }
  refreshPrograms();
  return { declined: true };
});
