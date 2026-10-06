import { prisma } from "@/shared/lib/prisma";

/**
 * The workout to attach to a completed program session: only the member's own one, and only once (the link is unique).
 * The session is marked completed even when the workout is not on the server yet (offline, upload still waiting) or
 * belongs to somebody else: a missing link never loses the progress.
 */
export async function linkableWorkoutSessionId(userId: string, workoutSessionId: string | null | undefined, progressId: string) {
  if (!workoutSessionId) return null;
  const [owned, taken] = await Promise.all([
    prisma.workoutSession.findFirst({ where: { id: workoutSessionId, userId }, select: { id: true } }),
    prisma.userSessionProgress.findFirst({ where: { workoutSessionId, id: { not: progressId } }, select: { id: true } }),
  ]);
  return owned && !taken ? owned.id : null;
}
