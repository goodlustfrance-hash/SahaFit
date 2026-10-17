import type { Prisma } from "@prisma/client";
import type { CoachPlanKey } from "@/features/billing/model/plans";

import { SiteConfig } from "@/shared/config/site-config";

/**
 * Rules of the administrator's user management: premium access given by hand, bans, list filters and the accounts an
 * admin may not change. Pure functions, so the server actions and the pages share (and the tests pin) the same rules.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Premium access the admin can give: a period from today, or for life. */
export const PREMIUM_GRANTS = ["1m", "3m", "1y", "lifetime"] as const;
export type PremiumGrant = (typeof PREMIUM_GRANTS)[number];

export const PREMIUM_GRANT_LABELS: Record<PremiumGrant, string> = {
  "1m": "1 mois",
  "3m": "3 mois",
  "1y": "1 an",
  lifetime: "À vie",
};

/** End of a granted access (null = for life). Months are calendar months, like a subscription. */
export function premiumUntilFor(grant: PremiumGrant, now: Date): Date | null {
  if (grant === "lifetime") return null;
  const until = new Date(now);
  until.setMonth(until.getMonth() + (grant === "1m" ? 1 : grant === "3m" ? 3 : 12));
  return until;
}

/** Coach plans the admin can offer for life (billing/model/coach-grant.ts). */
export const COACH_GRANT_LABELS: Record<CoachPlanKey, string> = {
  coach_starter: "Coach Starter",
  coach_pro: "Coach Pro",
  coach_elite: "Coach Elite",
};

export interface PremiumFields {
  isPremium: boolean | null;
  premiumUntil: Date | null;
}

export type PremiumStatus =
  | { kind: "none" }
  | { kind: "lifetime" }
  | { kind: "until"; until: Date }
  | { kind: "expired"; until: Date };

export function premiumStatus({ isPremium, premiumUntil }: PremiumFields, now: Date): PremiumStatus {
  if (!isPremium) return { kind: "none" };
  if (!premiumUntil) return { kind: "lifetime" };
  return premiumUntil.getTime() > now.getTime() ? { kind: "until", until: premiumUntil } : { kind: "expired", until: premiumUntil };
}

const parisDay = (date: Date) => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(date);

/**
 * The duration button that matches the access in force, to show it selected: "lifetime" for life, a duration whose end
 * falls on the same day as the access's (it was given today), else null (the end date says the rest).
 */
export function premiumGrantOf(status: PremiumStatus, now: Date): PremiumGrant | null {
  if (status.kind === "lifetime") return "lifetime";
  if (status.kind !== "until") return null;
  const day = parisDay(status.until);
  return (
    PREMIUM_GRANTS.find((grant) => {
      const end = premiumUntilFor(grant, now);
      return end !== null && parisDay(end) === day;
    }) ?? null
  );
}

export function hasPremiumAccess(user: PremiumFields, now: Date): boolean {
  const { kind } = premiumStatus(user, now);
  return kind === "lifetime" || kind === "until";
}

/** Ban lengths offered to the admin, in seconds (null = until the admin lifts it). */
export const BAN_DURATIONS = {
  "1d": 24 * 60 * 60,
  "7d": 7 * 24 * 60 * 60,
  "30d": 30 * 24 * 60 * 60,
  permanent: null,
} as const;
export type BanDuration = keyof typeof BAN_DURATIONS;

export const BAN_DURATION_LABELS: Record<BanDuration, string> = {
  "1d": "24 heures",
  "7d": "7 jours",
  "30d": "30 jours",
  permanent: "Définitif",
};

export function banExpiresFor(duration: BanDuration, now: Date): Date | null {
  const seconds = BAN_DURATIONS[duration];
  return seconds === null ? null : new Date(now.getTime() + seconds * 1000);
}

export interface BanFields {
  banned: boolean | null;
  banExpires: Date | null;
}

/** A ban whose end date has passed no longer counts (better-auth clears it at the next sign-in). */
export function isBanActive({ banned, banExpires }: BanFields, now: Date): boolean {
  return Boolean(banned) && (!banExpires || banExpires.getTime() > now.getTime());
}

/**
 * The accounts isBanActive() lets through, as a query: never banned or the ban has ended. `banned` is nullable and
 * `{ banned: { not: true } }` would leave the NULL rows out (SQL), hence the three cases.
 */
export function notBannedWhere(now: Date): Prisma.UserWhereInput {
  return { OR: [{ banned: null }, { banned: false }, { banExpires: { lte: now } }] };
}

/** Filters of the users list. */
export const USER_FILTERS = ["all", "new", "admins", "coaches", "premium", "banned", "unverified"] as const;
export type UserFilter = (typeof USER_FILTERS)[number];

export const USER_FILTER_LABELS: Record<UserFilter, string> = {
  all: "Tous",
  new: "Nouveaux (7 j)",
  admins: "Admins",
  coaches: "Coachs",
  premium: "Premium",
  banned: "Bannis",
  unverified: "E-mail non confirmé",
};

export function parseUserFilter(value: string | undefined): UserFilter {
  return USER_FILTERS.includes(value as UserFilter) ? (value as UserFilter) : "all";
}

export function userFilterWhere(filter: UserFilter, now: Date): Prisma.UserWhereInput {
  switch (filter) {
    case "new":
      return { createdAt: { gte: new Date(now.getTime() - 7 * DAY_MS) } };
    case "admins":
      return { role: "admin" };
    case "coaches":
      // The account type lives in the onboarding JSON, next to the keys the mobile app uses
      return { onboardingPreferences: { path: ["accountType"], equals: "coach" } };
    case "premium":
      return { isPremium: true, OR: [{ premiumUntil: null }, { premiumUntil: { gt: now } }] };
    case "banned":
      return { banned: true, OR: [{ banExpires: null }, { banExpires: { gt: now } }] };
    case "unverified":
      return { emailVerified: false };
    default:
      return {};
  }
}

/** Free-text search on the name, the e-mail or the id. */
export function userSearchWhere(query: string): Prisma.UserWhereInput {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return {};
  return {
    AND: words.map((word) => ({
      OR: [
        { email: { contains: word, mode: "insensitive" } },
        { name: { contains: word, mode: "insensitive" } },
        { firstName: { contains: word, mode: "insensitive" } },
        { lastName: { contains: word, mode: "insensitive" } },
        { id: word },
      ],
    })),
  };
}

export type UserAdminChange = "role" | "account_type" | "premium" | "ban" | "delete";

export const PROTECTION_MESSAGES = {
  SELF: "Tu ne peux pas faire ça sur ton propre compte.",
  OWNER: "Le compte propriétaire de SahaFit est protégé.",
} as const;
export type ProtectionCode = keyof typeof PROTECTION_MESSAGES;

/**
 * Why an admin may not make a change to an account, or null when they may. An admin cannot demote, ban or delete
 * themselves (they would lock themselves out), and nobody can do it to the owner's account.
 */
export function protectionFor(
  actor: { id: string },
  target: { id: string; email: string },
  change: UserAdminChange,
): ProtectionCode | null {
  const locking = change === "role" || change === "ban" || change === "delete";
  if (!locking) return null;
  if (target.email.toLowerCase() === SiteConfig.email.admin.toLowerCase()) return "OWNER";
  if (actor.id === target.id) return "SELF";
  return null;
}

/** How the person signed up, from their better-auth accounts. */
export function signupMethods(providerIds: string[]): string[] {
  const labels = providerIds.map((id) => (id === "credential" ? "E-mail" : id === "google" ? "Google" : id));
  return [...new Set(labels)];
}

export function displayName(user: { name: string; firstName: string; lastName: string; email: string }): string {
  const full = `${user.firstName} ${user.lastName}`.trim();
  return full || user.name.trim() || user.email;
}
