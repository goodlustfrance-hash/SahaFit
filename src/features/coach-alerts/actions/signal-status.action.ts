"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";

import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import { canHandleSignal } from "@/features/ai-coach/server/signals.server";

/**
 * Marks an alert as seen, resolved, or open again. Admins handle every alert; a coach with a coach plan in force only the
 * alerts shared with coaches about members following one of their programs.
 */
export const setSignalStatusAction = authenticatedActionClient
  .schema(z.object({ signalId: z.string().min(1), status: z.enum(["open", "acknowledged", "resolved"]) }))
  .action(async ({ parsedInput, ctx }) => {
    if (!(await canHandleSignal(ctx.user, parsedInput.signalId))) throw new ActionError("FORBIDDEN");

    const reopened = parsedInput.status === "open";
    await prisma.aiSignal.update({
      where: { id: parsedInput.signalId },
      data: { status: parsedInput.status, handledById: reopened ? null : ctx.user.id, handledAt: reopened ? null : new Date() },
    });
    revalidatePath("/[locale]/coach/alerts", "page");
    revalidatePath("/[locale]/admin/ai-signals", "page");
    return { status: parsedInput.status };
  });
