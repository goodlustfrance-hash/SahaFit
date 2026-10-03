/**
 * Free allowance of "What's in my fridge" for a member (each use is a paid call to Claude): a few photo analyses (of the
 * ingredients or of a plate) and a few menus, then the subscription. Admins and premium members are not counted. Pure
 * values, shared by the server (fridge-quota.server.ts) and the page.
 */
export const FREE_FRIDGE_USES = { analyses: 2, menus: 2 } as const;

export type FridgeUseKind = keyof typeof FREE_FRIDGE_USES;

export interface FridgeAllowance {
  unlimited: boolean;
  analysesLeft: number;
  menusLeft: number;
}

/** The kind of use a request of the API spends: reading photos, of the ingredients or of a plate, is an analysis. */
export const fridgeUseKind = (mode: "detect" | "plate" | "cook"): FridgeUseKind => (mode === "cook" ? "menus" : "analyses");

/** What is left, from what was used (no row yet: nothing used). */
export function allowanceFrom(used: { analyses: number; menus: number } | null, unlimited: boolean): FridgeAllowance {
  const left = (kind: FridgeUseKind) => Math.max(0, FREE_FRIDGE_USES[kind] - (used?.[kind] ?? 0));
  return { unlimited, analysesLeft: left("analyses"), menusLeft: left("menus") };
}

/** Whether a use of that kind can still be made. */
export const canUse = (allowance: FridgeAllowance, kind: FridgeUseKind): boolean =>
  allowance.unlimited || (kind === "analyses" ? allowance.analysesLeft : allowance.menusLeft) > 0;
