import { AiMessageRole } from "@prisma/client";

import {
  activityModule,
  cohortWhere,
  firstActivities,
  memberActivities,
  needsExerciseSlugs,
  subscriptionMembers,
  summarizeFunnel,
  type FunnelModule,
  type FunnelSummary,
} from "../model/member-funnel";

import type { UsageRow } from "../model/usage-totals";

import { prisma } from "@/shared/lib/prisma";
import { isFitnessProfileComplete, parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";

/**
 * The queries of the admin's "Parcours des membres": a few columns per table, for the accounts of the cohort only,
 * asked by batches of ids. Nothing personal leaves this file: the page only gets totals.
 */

/** Ids per query: few round trips (most tables have no index on userId), far below PostgreSQL's parameter limit. */
const ID_BATCH = 5000;

async function inBatches<T>(ids: readonly string[], query: (batch: string[]) => Promise<T[]>): Promise<T[]> {
  const rows: T[] = [];
  for (let start = 0; start < ids.length; start += ID_BATCH) {
    // One row at a time: a batch of ids can return far more rows than push(...rows) takes as arguments
    for (const row of await query(ids.slice(start, start + ID_BATCH))) rows.push(row);
  }
  return rows;
}

/** The slugEn of the exercises of these workouts. */
async function exerciseSlugs(workoutIds: readonly string[]): Promise<Map<string, Array<string | null>>> {
  const rows = await inBatches(workoutIds, (batch) =>
    prisma.workoutSessionExercise.findMany({
      where: { workoutSessionId: { in: batch } },
      select: { workoutSessionId: true, exercise: { select: { slugEn: true } } },
    }),
  );
  const slugs = new Map<string, Array<string | null>>();
  for (const row of rows) slugs.set(row.workoutSessionId, [...(slugs.get(row.workoutSessionId) ?? []), row.exercise.slugEn]);
  return slugs;
}

/** The funnel of the accounts created since `start`. */
export async function getMemberFunnel(start: Date): Promise<FunnelSummary> {
  const cohort = await prisma.user.findMany({
    where: cohortWhere(start),
    select: { id: true, emailVerified: true, onboardingPreferences: true },
  });
  const ids = cohort.map((member) => member.id);

  const [workouts, runs, programSessions, subscriptions, coachAi, chefAi] = await Promise.all([
    inBatches(ids, (batch) =>
      prisma.workoutSession.findMany({
        where: { userId: { in: batch }, endedAt: { not: null } },
        select: { id: true, userId: true, endedAt: true, userSessionProgress: { select: { id: true } } },
      }),
    ),
    inBatches(ids, (batch) =>
      prisma.runSession.findMany({
        where: { userId: { in: batch }, status: "finished", deletedAt: null },
        select: { userId: true, startedAt: true, endedAt: true },
      }),
    ),
    inBatches(ids, (batch) =>
      prisma.userSessionProgress.findMany({
        where: { completedAt: { not: null }, enrollment: { userId: { in: batch } } },
        select: { completedAt: true, workoutSessionId: true, enrollment: { select: { userId: true } } },
      }),
    ),
    // Website and store subscriptions alike; the stores' test purchases are not members' choices
    inBatches(ids, async (batch) => {
      const select = { userId: true, status: true, trialEnd: true } as const;
      const [web, store] = await Promise.all([
        prisma.stripeSubscription.findMany({ where: { userId: { in: batch } }, select }),
        prisma.storeSubscription.findMany({ where: { userId: { in: batch }, sandbox: false }, select }),
      ]);
      return [...web, ...store];
    }),
    inBatches(ids, (batch) =>
      prisma.aiConversation.findMany({
        where: { userId: { in: batch }, messages: { some: { role: AiMessageRole.user } } },
        select: { userId: true },
        distinct: ["userId"],
      }),
    ),
    // Chef IA keeps counters only: the free uses (lifetime) and the Premium or trial uses (per day)
    inBatches(ids, async (batch) => {
      const [free, monthly] = await Promise.all([
        prisma.fridgeUsage.findMany({
          where: { userId: { in: batch }, OR: [{ analyses: { gt: 0 } }, { menus: { gt: 0 } }] },
          select: { userId: true },
        }),
        prisma.aiUsageDay.findMany({
          where: { userId: { in: batch }, chefUses: { gt: 0 } },
          select: { userId: true },
          distinct: ["userId"],
        }),
      ]);
      return [...free, ...monthly];
    }),
  ]);

  const firsts = firstActivities(
    memberActivities({
      workouts: workouts.flatMap(({ id, userId, endedAt, userSessionProgress }) =>
        endedAt ? [{ id, userId, endedAt, inProgram: userSessionProgress !== null }] : [],
      ),
      runs: runs.map((run) => ({ userId: run.userId, at: run.endedAt ?? run.startedAt })),
      programSessions: programSessions.flatMap((session) =>
        session.completedAt
          ? [{ userId: session.enrollment.userId, completedAt: session.completedAt, workoutSessionId: session.workoutSessionId }]
          : [],
      ),
    }),
  );

  // Only the first workouts that may be Pilates or rounds need their exercises
  const slugs = await exerciseSlugs([...firsts.values()].flatMap(({ first }) => (needsExerciseSlugs(first) ? [first.workoutId] : [])));
  const modules = new Map<string, { module: FunnelModule; returned: boolean }>();
  for (const [userId, { first, returned }] of firsts) {
    modules.set(userId, { module: activityModule(first, first.kind === "workout" ? slugs.get(first.workoutId) : []), returned });
  }

  const { trial, paying } = subscriptionMembers(subscriptions);
  return summarizeFunnel({
    members: cohort.map((member) => ({
      id: member.id,
      emailVerified: member.emailVerified,
      profileComplete: isFitnessProfileComplete(parseFitnessProfile(member.onboardingPreferences)),
    })),
    firsts: modules,
    trial,
    paying,
    coachAi: new Set(coachAi.map((row) => row.userId)),
    chefAi: new Set(chefAi.map((row) => row.userId)),
  });
}

/**
 * The anonymous counters of the days from `start` on, summed by event and label, the largest first. Null when they
 * cannot be read: the usage_counters migration is not applied yet (the page says so).
 */
export async function getUsageTotals(start: Date): Promise<UsageRow[] | null> {
  try {
    const rows = await prisma.usageCounter.groupBy({
      by: ["event", "label"],
      where: { day: { gte: start } },
      _sum: { count: true },
      orderBy: { _sum: { count: "desc" } },
    });
    return rows.map((row) => ({ event: row.event, label: row.label, count: row._sum.count ?? 0 }));
  } catch (error) {
    console.warn(`[funnel] usage counters not read: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}
