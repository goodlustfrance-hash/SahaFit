"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";

import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { coachSignalsWhere } from "@/features/ai-coach/server/signals.server";

/**
 * Marks an alert as seen, resolved, or open again. Admins handle every alert; a coach only the alerts shared with
 * coaches about members following one of their programs.
 */
export const setSignalStatusAction = authenticatedActionClient
  .schema(z.object({ signalId: z.string().min(1), status: z.enum(["open", "acknowledged", "resolved"]) }))
  .action(async ({ parsedInput, ctx }) => {
    const isAdmin = ctx.user.role === "admin";
    let allowed = isAdmin;
    if (!allowed) {
      const viewer = await prisma.user.findUnique({ where: { id: ctx.user.id }, select: { onboardingPreferences: true } });
      if (parseFitnessProfile(viewer?.onboardingPreferences).accountType === "coach") {
        allowed = (await prisma.aiSignal.count({ where: { AND: [{ id: parsedInput.signalId }, coachSignalsWhere(ctx.user.id)] } })) === 1;
      }
    }
    if (!allowed) throw new ActionError("FORBIDDEN");

    const reopened = parsedInput.status === "open";
    await prisma.aiSignal.update({
      where: { id: parsedInput.signalId },
      data: { status: parsedInput.status, handledById: reopened ? null : ctx.user.id, handledAt: reopened ? null : new Date() },
    });
    revalidatePath("/[locale]/coach/alerts", "page");
    revalidatePath("/[locale]/admin/ai-signals", "page");
    return { status: parsedInput.status };
  });
