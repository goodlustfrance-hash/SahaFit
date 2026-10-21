import { UserRole } from "@prisma/client";

import type { Prisma } from "@prisma/client";

import { isPilatesWorkout } from "@/features/workout-builder/model/pilates-builder";
import { HIIT_ID_PREFIX } from "@/features/hiit/model/session";

/**
 * The admin's "Parcours des membres" (docs/parcours-membres.md): what the accounts created in a period did, from the
 * data the service already keeps for them, counted per member and never shown one by one. Pure rules, so the page and
 * the tests share them; the queries are in server/member-funnel.server.ts.
 */

/** The cohort: accounts created since `start`, the administrators' own left out (role null is a member). */
export function cohortWhere(start: Date): Prisma.UserWhereInput {
  return { createdAt: { gte: start }, OR: [{ role: null }, { role: { not: UserRole.admin } }] };
}

// ---------------------------------------------------------------------------------------------------------------
// Modules of the first activity
// ---------------------------------------------------------------------------------------------------------------

export const FUNNEL_MODULES = ["builder", "pilates", "hiit", "rounds", "running", "program"] as const;
export type FunnelModule = (typeof FUNNEL_MODULES)[number];

export const FUNNEL_MODULE_LABELS: Record<FunnelModule, string> = {
  builder: "Séance sur mesure",
  pilates: "Pilates",
  hiit: "HIIT / Tabata",
  rounds: "Rounds / combat",
  running: "Course",
  program: "Programme",
};

/** The bag rounds and shadow boxing (bag-rounds-trainer.tsx): a "local-<time>" id and one of these two drills. */
const ROUNDS_ID_PREFIX = "local-";
const ROUNDS_DRILLS: ReadonlySet<string> = new Set(["sf-heavy-bag-punches", "sf-shadow-boxing"]);

/**
 * A finished activity of a member: a workout (builder, Pilates, HIIT and rounds all save one, told apart by their id and
 * their exercises), a finished run, or a program session marked done.
 */
export type FunnelActivity =
  | { kind: "workout"; userId: string; at: Date; workoutId: string; inProgram: boolean }
  | { kind: "run"; userId: string; at: Date }
  | { kind: "program"; userId: string; at: Date };

/**
 * The activities of the members: every finished workout, run and program session. A program session done with a workout
 * saved on the server is that workout (counted once, as a program); one whose workout is not uploaded counts alone.
 */
export function memberActivities({
  workouts,
  runs,
  programSessions,
}: {
  workouts: ReadonlyArray<{ id: string; userId: string; endedAt: Date; inProgram: boolean }>;
  runs: ReadonlyArray<{ userId: string; at: Date }>;
  programSessions: ReadonlyArray<{ userId: string; completedAt: Date; workoutSessionId: string | null }>;
}): FunnelActivity[] {
  const workoutIds = new Set(workouts.map((workout) => workout.id));
  return [
    ...workouts.map((workout) => ({
      kind: "workout" as const,
      userId: workout.userId,
      at: workout.endedAt,
      workoutId: workout.id,
      inProgram: workout.inProgram,
    })),
    ...runs.map((run) => ({ kind: "run" as const, userId: run.userId, at: run.at })),
    ...programSessions
      .filter((session) => !session.workoutSessionId || !workoutIds.has(session.workoutSessionId))
      .map((session) => ({ kind: "program" as const, userId: session.userId, at: session.completedAt })),
  ];
}

/** Whether the module of this activity depends on its exercises (a builder id can be a Pilates or a rounds workout). */
export function needsExerciseSlugs(activity: FunnelActivity): activity is Extract<FunnelActivity, { kind: "workout" }> {
  return (
    activity.kind === "workout" &&
    !activity.inProgram &&
    !activity.workoutId.startsWith(HIIT_ID_PREFIX) &&
    !activity.workoutId.startsWith(ROUNDS_ID_PREFIX)
  );
}

/** The module of an activity; `slugs` are the slugEn of a workout's exercises (only read when needsExerciseSlugs). */
export function activityModule(activity: FunnelActivity, slugs: ReadonlyArray<string | null> = []): FunnelModule {
  if (activity.kind === "run") return "running";
  if (activity.kind === "program" || activity.inProgram) return "program";
  if (activity.workoutId.startsWith(HIIT_ID_PREFIX)) return "hiit";
  if (activity.workoutId.startsWith(ROUNDS_ID_PREFIX)) return "rounds";
  if (slugs.length > 0 && slugs.every((slug) => slug !== null && ROUNDS_DRILLS.has(slug))) return "rounds";
  if (isPilatesWorkout(slugs.map((slugEn) => ({ slugEn })))) return "pilates";
  return "builder";
}

/** "Revenu" means a second finished activity within this many days after the first one. */
export const RETURN_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Each member's first finished activity, and whether a second one followed within RETURN_DAYS (the same day counts). */
export function firstActivities(activities: readonly FunnelActivity[]): Map<string, { first: FunnelActivity; returned: boolean }> {
  const byMember = new Map<string, FunnelActivity[]>();
  for (const activity of activities) {
    const list = byMember.get(activity.userId);
    if (list) list.push(activity);
    else byMember.set(activity.userId, [activity]);
  }
  const result = new Map<string, { first: FunnelActivity; returned: boolean }>();
  for (const [userId, list] of byMember) {
    const [first, second] = [...list].sort((a, b) => a.at.getTime() - b.at.getTime());
    result.set(userId, { first, returned: second !== undefined && second.at.getTime() - first.at.getTime() <= RETURN_DAYS * DAY_MS });
  }
  return result;
}

// ---------------------------------------------------------------------------------------------------------------
// Subscriptions
// ---------------------------------------------------------------------------------------------------------------

/** A subscription that is paid today: in force and past its trial (past_due: a payment being retried). */
export const PAYING_STATUSES: readonly string[] = ["active", "past_due"];

/**
 * The members who started a trial (a trial end on one of their subscriptions, or a trial running) and those paying
 * today, from their website and store subscriptions (store test purchases left out by the query).
 */
export function subscriptionMembers(rows: ReadonlyArray<{ userId: string; status: string; trialEnd: Date | null }>): {
  trial: Set<string>;
  paying: Set<string>;
} {
  const trial = new Set<string>();
  const paying = new Set<string>();
  for (const row of rows) {
    if (row.trialEnd !== null || row.status === "trialing") trial.add(row.userId);
    if (PAYING_STATUSES.includes(row.status)) paying.add(row.userId);
  }
  return { trial, paying };
}

// ---------------------------------------------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------------------------------------------

/** A share of the cohort in percent with one decimal; null without anyone to divide by. */
export function percentOf(count: number, total: number): number | null {
  return total > 0 ? Math.round((count / total) * 1000) / 10 : null;
}

export interface FunnelMember {
  id: string;
  emailVerified: boolean;
  profileComplete: boolean;
}

export const FUNNEL_STEPS = ["signups", "verified", "profile", "activity", "returned", "trial", "paying"] as const;
export type FunnelStepKey = (typeof FUNNEL_STEPS)[number];

export const FUNNEL_STEP_LABELS: Record<FunnelStepKey, string> = {
  signups: "Inscriptions",
  verified: "E-mail confirmé",
  profile: "Profil sportif rempli",
  activity: "1re activité terminée",
  returned: `Revenu sous ${RETURN_DAYS} jours`,
  trial: "Essai commencé",
  paying: "Abonné payant",
};

export interface FunnelCount {
  count: number;
  /** Share of the cohort */
  percent: number | null;
}

export interface FunnelModuleRow {
  module: FunnelModule;
  /** Members whose first activity was in this module, and their share of the cohort */
  first: FunnelCount;
  /** Those of them who came back within RETURN_DAYS, and their share of the module's first activities */
  returned: { count: number; percent: number | null };
}

export interface FunnelSummary {
  total: number;
  steps: Record<FunnelStepKey, FunnelCount>;
  coachAi: FunnelCount;
  chefAi: FunnelCount;
  modules: FunnelModuleRow[];
}

/** The numbers of the page, for the cohort only (a member outside it in the sets is ignored). */
export function summarizeFunnel({
  members,
  firsts,
  trial,
  paying,
  coachAi,
  chefAi,
}: {
  members: readonly FunnelMember[];
  firsts: ReadonlyMap<string, { module: FunnelModule; returned: boolean }>;
  trial: ReadonlySet<string>;
  paying: ReadonlySet<string>;
  coachAi: ReadonlySet<string>;
  chefAi: ReadonlySet<string>;
}): FunnelSummary {
  const total = members.length;
  const share = (count: number): FunnelCount => ({ count, percent: percentOf(count, total) });
  const count = (keep: (member: FunnelMember) => boolean) => share(members.filter(keep).length);
  const cohortFirsts = members.flatMap((member) => {
    const first = firsts.get(member.id);
    return first ? [first] : [];
  });

  return {
    total,
    steps: {
      signups: share(total),
      verified: count((member) => member.emailVerified),
      profile: count((member) => member.profileComplete),
      activity: share(cohortFirsts.length),
      returned: share(cohortFirsts.filter((first) => first.returned).length),
      trial: count((member) => trial.has(member.id)),
      paying: count((member) => paying.has(member.id)),
    },
    coachAi: count((member) => coachAi.has(member.id)),
    chefAi: count((member) => chefAi.has(member.id)),
    modules: FUNNEL_MODULES.map((module) => {
      const started = cohortFirsts.filter((first) => first.module === module);
      const returned = started.filter((first) => first.returned).length;
      return { module, first: share(started.length), returned: { count: returned, percent: percentOf(returned, started.length) } };
    }),
  };
}
