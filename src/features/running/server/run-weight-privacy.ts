import { Prisma } from "@prisma/client";

import type { PrismaClient } from "@prisma/client";

import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";

/**
 * Health-data consent and the runs stored on the server (the rules are in sync/run-weight-scrub.ts).
 *
 * - Withdrawal: saveOnboardingPreferences (web profile form and PUT /api/user/preferences) runs scrubRunWeights in the
 *   transaction that clears the profile weight: run_sessions.weightKg, config.weightKg / weightSource and
 *   summary.calories.weightKg become null for every run of the user; activeKcal and the calorie status are kept.
 *   Revisions are not bumped (the content of a run did not change for the runner): a device copy keeps its revision,
 *   and each device scrubs its own copy.
 * - While the consent is withdrawn (or was never given), uploads are stored without the weight (sync route).
 */

/**
 * The UPDATE removing every copy of the weight from the runs of one user. The user id is a bound parameter; the
 * JSON paths are constants. Tombstones and runs without a weight are not touched.
 */
export function scrubRunWeightsSql(userId: string): Prisma.Sql {
  return Prisma.sql`
    UPDATE "run_sessions"
    SET "weightKg" = NULL,
        "config" = CASE WHEN jsonb_typeof("config") = 'object'
          THEN jsonb_set(jsonb_set("config", '{weightKg}', 'null'::jsonb), '{weightSource}', 'null'::jsonb)
          ELSE "config" END,
        "summary" = CASE WHEN jsonb_typeof("summary" -> 'calories') = 'object'
          THEN jsonb_set("summary", '{calories,weightKg}', 'null'::jsonb)
          ELSE "summary" END,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "userId" = ${userId}
      AND "deletedAt" IS NULL
      AND ("weightKg" IS NOT NULL
        OR "config" -> 'weightKg' <> 'null'::jsonb
        OR "config" -> 'weightSource' <> 'null'::jsonb
        OR "summary" -> 'calories' -> 'weightKg' <> 'null'::jsonb)`;
}

/** Runs the scrub (a PrismaPromise: it can join a batch $transaction). Resolves with the number of runs changed. */
export function scrubRunWeights(db: Pick<PrismaClient, "$executeRaw">, userId: string): Prisma.PrismaPromise<number> {
  return db.$executeRaw(scrubRunWeightsSql(userId));
}

/** The health-data consent of the fitness profile (false when never given or withdrawn, or without a profile). */
export async function hasHealthDataConsent(db: Pick<PrismaClient, "user">, userId: string): Promise<boolean> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { onboardingPreferences: true } });
  return parseFitnessProfile(user?.onboardingPreferences).healthDataConsent === true;
}
