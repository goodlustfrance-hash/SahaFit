/**
 * Free allowance of "What's in my fridge" for a member (each use is a paid call to Claude): a few photo analyses (of the
 * ingredients or of a plate) and a few menus, then the subscription. Admins and premium members are not counted. Pure
 * values, shared by the server (fridge-quota.server.ts) and the page.
 */
export const FREE_FRIDGE_USES = { analyses: 2, menus: 2 } as const;

/** Credits a use takes once the free ones are used up (features/ai-credits/model/credits.ts: AI_CREDIT_COST.chefUse). */
export const FRIDGE_CREDIT_COST = 5;

export type FridgeUseKind = keyof typeof FREE_FRIDGE_USES;

export interface FridgeAllowance {
  unlimited: boolean;
  analysesLeft: number;
  menusLeft: number;
  /** AI credits the member bought: they pay for uses beyond the free ones. */
  credits: number;
}

/** The kind of use a request of the API spends: reading photos, of the ingredients or of a plate, is an analysis. */
export const fridgeUseKind = (mode: "detect" | "plate" | "cook"): FridgeUseKind => (mode === "cook" ? "menus" : "analyses");

/** What is left, from what was used (no row yet: nothing used). */
export function allowanceFrom(used: { analyses: number; menus: number } | null, unlimited: boolean, credits = 0): FridgeAllowance {
  const left = (kind: FridgeUseKind) => Math.max(0, FREE_FRIDGE_USES[kind] - (used?.[kind] ?? 0));
  return { unlimited, analysesLeft: left("analyses"), menusLeft: left("menus"), credits };
}

/** Whether a use of that kind can still be made: free ones left, else enough credits. */
export const canUse = (allowance: FridgeAllowance, kind: FridgeUseKind): boolean =>
  allowance.unlimited || (kind === "analyses" ? allowance.analysesLeft : allowance.menusLeft) > 0 || allowance.credits >= FRIDGE_CREDIT_COST;
