"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";

import { prisma } from "@/shared/lib/prisma";
import { authenticatedActionClient } from "@/shared/api/safe-actions";

/**
 * A coach withdraws one of their invitations not answered yet (an address typed wrong, a client who signed up with
 * another one): the seat it kept in the coach plan is free again. Only the coach's own invitations.
 */
export const cancelProgramInvitationAction = authenticatedActionClient
  .schema(z.object({ invitationId: z.string().min(1).max(64) }))
  .action(async ({ parsedInput, ctx }) => {
    const { count } = await prisma.programInvitation.deleteMany({ where: { id: parsedInput.invitationId, coachId: ctx.user.id } });
    revalidatePath("/[locale]/profile", "page");
    return { cancelled: count === 1 };
  });
