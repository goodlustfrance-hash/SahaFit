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
import {
  clearBlockedCoachNotifications,
  notifyCoachBlocked,
  notifyProgramReported,
} from "@/features/coach/server/coach-notifications.server";
import { blockCoach, unblockCoach } from "@/features/coach/model/coach-blocks";

const refresh = () => {
  revalidatePath("/[locale]/programs", "page");
  revalidatePath("/[locale]/programs/[slug]", "page");
  revalidatePath("/[locale]/profile", "page");
};

const coachSchema = z.object({ coachId: z.string().min(1) });

/**
 * The member blocks a coach: no more programs from them, and they leave the coach's programs (coach-blocks.ts), so what
 * the coach sent leaves the member's bell too. Every admin is told in the bell, once per block (blocking again, or a
 * retry, tells nobody twice; a block undone and made again moves the same notification up while unread, within an
 * hourly limit per member); the coach never is.
 */
export const blockCoachAction = authenticatedActionClient.schema(coachSchema).action(async ({ parsedInput, ctx }) => {
  const result = await blockCoach(prisma, { id: ctx.user.id, email: ctx.user.email }, parsedInput.coachId);
  if (result.status === "not_found") throw new ActionError("NOT_FOUND");
  refresh();
  await clearBlockedCoachNotifications(ctx.user.id, result.coach.id);
  if (result.created) await notifyCoachBlocked(ctx.user, result.coach);
  return { blocked: true, leftPrograms: result.leftPrograms };
});

/** The member unblocks a coach from their profile: the coach may send them programs again. */
export const unblockCoachAction = authenticatedActionClient.schema(coachSchema).action(async ({ parsedInput, ctx }) => {
  await unblockCoach(prisma, ctx.user.id, parsedInput.coachId);
  refresh();
  return { unblocked: true };
});

/**
 * The member reports a coach's program to the SahaFit team: an e-mail to the contact address, and a notification in
 * the bell of every admin (with the reason). The report has reached the team when either one got through, so the
 * member is not asked to send it again (each retry would be one more report). Errors: NOT_FOUND (no such program by
 * another account), RATE_LIMITED (10 reports an hour), NOT_SENT (neither the e-mail nor a notification could be made).
 */
export const reportCoachProgramAction = authenticatedActionClient
  .schema(z.object({ programId: z.string().min(1), reason: z.string().trim().max(COACH_REPORT_REASON_MAX).optional() }))
  .action(async ({ parsedInput, ctx }) => {
    // Counted before the lookup: program ids cannot be tried in a loop either
    if (!coachReportLimiter.take(ctx.user.id)) throw new ActionError("RATE_LIMITED");
    const program = await findReportedProgram(parsedInput.programId, ctx.user.id);
    if (!program) throw new ActionError("NOT_FOUND");
    let emailed = true;
    try {
      await emailCoachReport({ member: { id: ctx.user.id, email: ctx.user.email }, program, reason: parsedInput.reason, date: new Date() });
    } catch (error) {
      emailed = false;
      console.error(`[coach-report] e-mail not sent: ${error instanceof Error ? error.message : String(error)}`);
    }
    const admins = await notifyProgramReported(ctx.user, program, parsedInput.reason);
    if (!emailed && admins === 0) throw new ActionError("NOT_SENT");
    // Never the reason in the logs
    console.info(`[coach-report] report sent (e-mail: ${emailed ? "yes" : "no"}, admins notified: ${admins})`);
    return { reported: true };
  });
