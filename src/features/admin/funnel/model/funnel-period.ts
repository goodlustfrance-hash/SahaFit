/**
 * The periods of the admin's "Parcours des membres" (?period=): the last 7, 30 or 90 days, or everything since the
 * payments opened. A period is made of whole UTC days, today included, like the anonymous counters (one row per UTC day).
 */

export const FUNNEL_PERIODS = ["7", "30", "90", "launch"] as const;
export type FunnelPeriod = (typeof FUNNEL_PERIODS)[number];

export const DEFAULT_FUNNEL_PERIOD: FunnelPeriod = "30";

/** The day the payments opened on SahaFit (Stripe and the stores). */
export const PAYMENTS_OPENED_DAY = "2026-09-28";

export const FUNNEL_PERIOD_LABELS: Record<FunnelPeriod, string> = {
  "7": "7 jours",
  "30": "30 jours",
  "90": "90 jours",
  launch: "Depuis le 28 septembre 2026",
};

export function parseFunnelPeriod(value: string | string[] | undefined): FunnelPeriod {
  return typeof value === "string" && (FUNNEL_PERIODS as readonly string[]).includes(value) ? (value as FunnelPeriod) : DEFAULT_FUNNEL_PERIOD;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** First instant of the period: 00:00 UTC of its first day (for "7": today and the 6 days before). */
export function funnelPeriodStart(period: FunnelPeriod, now: Date): Date {
  if (period === "launch") return new Date(`${PAYMENTS_OPENED_DAY}T00:00:00.000Z`);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(today - (Number(period) - 1) * DAY_MS);
}
