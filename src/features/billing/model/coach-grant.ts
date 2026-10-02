/**
 * A coach plan the administrator offers to an account (the store reviewers' test account, a partner coach), for life,
 * without a subscription. It is kept as a row of the licenses table, which the app did not use otherwise: one per
 * account, key `coach-grant:<user id>`, features `{ coachPlan }`, validUntil null. Only the admin user page writes it
 * (admin/users/actions/manage-user.action.ts), and it goes with the account (account/server/delete-account.server.ts).
 */
import { COACH_PLAN_ORDER, isCoachPlan, isPlanKey } from "./plans";

import type { CoachPlanKey } from "./plans";

export const COACH_GRANT_KEY_PREFIX = "coach-grant:";

export const coachGrantKey = (userId: string) => `${COACH_GRANT_KEY_PREFIX}${userId}`;

export interface CoachGrantRow {
  key: string;
  features: unknown;
  validFrom: Date;
  validUntil: Date | null;
}

const planOf = (features: unknown): CoachPlanKey | null => {
  if (!features || typeof features !== "object" || Array.isArray(features)) return null;
  const plan = (features as { coachPlan?: unknown }).coachPlan;
  return isPlanKey(plan) && isCoachPlan(plan) ? plan : null;
};

/** The best coach plan offered to the account and in force now, or null. */
export function coachGrantOf(rows: readonly CoachGrantRow[], now: Date): CoachPlanKey | null {
  let best: CoachPlanKey | null = null;
  for (const row of rows) {
    if (!row.key.startsWith(COACH_GRANT_KEY_PREFIX)) continue;
    if (row.validFrom.getTime() > now.getTime() || (row.validUntil && row.validUntil.getTime() <= now.getTime())) continue;
    const plan = planOf(row.features);
    if (plan && (best === null || COACH_PLAN_ORDER.indexOf(plan) > COACH_PLAN_ORDER.indexOf(best))) best = plan;
  }
  return best;
}
