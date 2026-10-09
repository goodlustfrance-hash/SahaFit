"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";

import { prisma } from "@/shared/lib/prisma";
import { authenticatedActionClient } from "@/shared/api/safe-actions";
import { notifyInvitationWithdrawn } from "@/features/coach/server/coach-notifications.server";

/**
 * A coach withdraws one of their invitations not answered yet (an address typed wrong, a client who signed up with
 * another one): the seat it kept in the coach plan is free again, and the member's "invites you" leaves their bell.
 * Only the coach's own invitations.
 */
export const cancelProgramInvitationAction = authenticatedActionClient
  .schema(z.object({ invitationId: z.string().min(1).max(64) }))
  .action(async ({ parsedInput, ctx }) => {
    const where = { id: parsedInput.invitationId, coachId: ctx.user.id };
    const invitation = await prisma.programInvitation.findFirst({ where, select: { email: true, programId: true, coachId: true } });
    const { count } = await prisma.programInvitation.deleteMany({ where });
    revalidatePath("/[locale]/profile", "page");
    // Only by the request that removed it
    if (count === 1 && invitation) await notifyInvitationWithdrawn(invitation);
    return { cancelled: count === 1 };
  });
