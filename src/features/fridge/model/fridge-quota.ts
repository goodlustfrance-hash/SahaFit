/**
 * Allowance of "What's in my fridge" (each use is a paid call to the AI): a free account is offered a few photo analyses
 * (of the ingredients or of a plate) and a few menus once; a Premium member gets a number of uses (analyses and menus
 * together) each month, fewer during the free trial, so a subscription always brings more than its uses cost. Admins
 * are not counted. Beyond it, AI credits pay. Pure values, shared by the server (fridge-quota.server.ts) and the page.
 */
export const FREE_FRIDGE_USES = { analyses: 2, menus: 2 } as const;
export const PREMIUM_FRIDGE_MONTHLY_USES = 30;
export const TRIAL_FRIDGE_USES = 10;

/** Credits a use takes once the free ones are used up (features/ai-credits/model/credits.ts: AI_CREDIT_COST.chefUse). */
export const FRIDGE_CREDIT_COST = 5;

export type FridgeUseKind = keyof typeof FREE_FRIDGE_USES;

export interface FridgeAllowance {
  unlimited: boolean;
  analysesLeft: number;
  menusLeft: number;
  /** AI credits the member bought: they pay for uses beyond the free ones. */
  credits: number;
  /** Premium: what is left of the uses of the month; null without Premium (or without a limit). */
  monthly: { left: number; limit: number } | null;
}

/** The kind of use a request of the API spends: reading photos, of the ingredients or of a plate, is an analysis. */
export const fridgeUseKind = (mode: "detect" | "plate" | "cook"): FridgeUseKind => (mode === "cook" ? "menus" : "analyses");

/** What is left, from what was used (no row yet: nothing used). */
export function allowanceFrom(
  used: { analyses: number; menus: number } | null,
  unlimited: boolean,
  credits = 0,
  monthly: { used: number; limit: number } | null = null,
): FridgeAllowance {
  const left = (kind: FridgeUseKind) => Math.max(0, FREE_FRIDGE_USES[kind] - (used?.[kind] ?? 0));
  return {
    unlimited,
    analysesLeft: left("analyses"),
    menusLeft: left("menus"),
    credits,
    monthly: monthly ? { left: Math.max(0, monthly.limit - monthly.used), limit: monthly.limit } : null,
  };
}

/** Whether a use of that kind can still be made: free ones left, else enough credits. */
export const canUse = (allowance: FridgeAllowance, kind: FridgeUseKind): boolean =>
  allowance.unlimited ||
  (allowance.monthly?.left ?? 0) > 0 ||
  (kind === "analyses" ? allowance.analysesLeft : allowance.menusLeft) > 0 ||
  allowance.credits >= FRIDGE_CREDIT_COST;
