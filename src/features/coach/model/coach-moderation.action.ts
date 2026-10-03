"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";

import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";
import {
  COACH_REPORT_REASON_MAX,
  coachReportLimiter,
  emailCoachReport,
  findReportedProgram,
} from "@/features/coach/server/coach-report.server";
import { blockCoach, unblockCoach } from "@/features/coach/model/coach-blocks";

const refresh = () => {
  revalidatePath("/[locale]/programs", "page");
  revalidatePath("/[locale]/programs/[slug]", "page");
  revalidatePath("/[locale]/profile", "page");
};

const coachSchema = z.object({ coachId: z.string().min(1) });

/** The member blocks a coach: no more programs from them, and they leave the coach's programs (coach-blocks.ts). */
export const blockCoachAction = authenticatedActionClient.schema(coachSchema).action(async ({ parsedInput, ctx }) => {
  const result = await blockCoach(prisma, { id: ctx.user.id, email: ctx.user.email }, parsedInput.coachId);
  if (result.status === "not_found") throw new ActionError("NOT_FOUND");
  refresh();
  return { blocked: true, leftPrograms: result.leftPrograms };
});

/** The member unblocks a coach from their profile: the coach may send them programs again. */
export const unblockCoachAction = authenticatedActionClient.schema(coachSchema).action(async ({ parsedInput, ctx }) => {
  await unblockCoach(prisma, ctx.user.id, parsedInput.coachId);
  refresh();
  return { unblocked: true };
});

/**
 * The member reports a coach's program to the SahaFit team (e-mail to the contact address). Errors: NOT_FOUND (no
 * such program by another account), RATE_LIMITED (10 reports an hour), NOT_SENT (the e-mail could not leave).
 */
export const reportCoachProgramAction = authenticatedActionClient
  .schema(z.object({ programId: z.string().min(1), reason: z.string().trim().max(COACH_REPORT_REASON_MAX).optional() }))
  .action(async ({ parsedInput, ctx }) => {
    // Counted before the lookup: program ids cannot be tried in a loop either
    if (!coachReportLimiter.take(ctx.user.id)) throw new ActionError("RATE_LIMITED");
    const program = await findReportedProgram(parsedInput.programId, ctx.user.id);
    if (!program) throw new ActionError("NOT_FOUND");
    try {
      await emailCoachReport({ member: { id: ctx.user.id, email: ctx.user.email }, program, reason: parsedInput.reason, date: new Date() });
    } catch (error) {
      console.error(`[coach-report] not sent: ${error instanceof Error ? error.message : String(error)}`);
      throw new ActionError("NOT_SENT");
    }
    // Never the reason in the logs
    console.info("[coach-report] report sent");
    return { reported: true };
  });
