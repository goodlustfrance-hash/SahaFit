import { USER_FILTERS, userFilterWhere, userSearchWhere, type UserFilter } from "../model/user-admin";

import { prisma } from "@/shared/lib/prisma";
import { parseFitnessProfile } from "@/features/fitness-profile/model/fitness-profile.schema";
import { coachGrantKey, coachGrantOf } from "@/features/billing/model/coach-grant";

export const USERS_PAGE_SIZE = 25;

const listSelect = {
  id: true,
  email: true,
  emailVerified: true,
  name: true,
  firstName: true,
  lastName: true,
  image: true,
  createdAt: true,
  role: true,
  banned: true,
  banExpires: true,
  isPremium: true,
  premiumUntil: true,
  onboardingPreferences: true,
  accounts: { select: { providerId: true } },
  _count: { select: { WorkoutSession: true, runSessions: true } },
} as const;

/** One page of the users list, newest first, with the count of every filter for the chips. */
export async function listUsersForAdmin({ query, filter, page }: { query: string; filter: UserFilter; page: number }) {
  const now = new Date();
  const where = { AND: [userFilterWhere(filter, now), userSearchWhere(query)] };
  const [total, rows, counts] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: listSelect,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * USERS_PAGE_SIZE,
      take: USERS_PAGE_SIZE,
    }),
    Promise.all(USER_FILTERS.map((key) => prisma.user.count({ where: userFilterWhere(key, now) }))),
  ]);

  return {
    total,
    pages: Math.max(1, Math.ceil(total / USERS_PAGE_SIZE)),
    counts: Object.fromEntries(USER_FILTERS.map((key, index) => [key, counts[index]])) as Record<UserFilter, number>,
    users: rows.map(({ onboardingPreferences, accounts, _count, ...user }) => ({
      ...user,
      accountType: parseFitnessProfile(onboardingPreferences).accountType,
      providers: accounts.map((account) => account.providerId),
      workouts: _count.WorkoutSession,
      runs: _count.runSessions,
    })),
  };
}

export type AdminUserRow = Awaited<ReturnType<typeof listUsersForAdmin>>["users"][number];

/** Everything the admin sees on one account's page. */
export async function getUserForAdmin(id: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      ...listSelect,
      locale: true,
      banReason: true,
      updatedAt: true,
      aiCredits: true,
      sessions: { select: { createdAt: true, updatedAt: true }, orderBy: { updatedAt: "desc" }, take: 1 },
      licenses: { where: { key: coachGrantKey(id) }, select: { key: true, features: true, validFrom: true, validUntil: true } },
      _count: {
        select: {
          WorkoutSession: true,
          runSessions: true,
          ownedPrograms: true,
          programEnrollments: true,
          sentInvitations: true,
          sessions: true,
        },
      },
    },
  });
  if (!user) return null;

  const { onboardingPreferences, accounts, sessions, licenses, _count, ...rest } = user;
  return {
    ...rest,
    coachGrant: coachGrantOf(licenses, new Date()),
    accountType: parseFitnessProfile(onboardingPreferences).accountType,
    providers: accounts.map((account) => account.providerId),
    lastSeenAt: sessions[0]?.updatedAt ?? null,
    counts: {
      workouts: _count.WorkoutSession,
      runs: _count.runSessions,
      ownedPrograms: _count.ownedPrograms,
      enrollments: _count.programEnrollments,
      invitations: _count.sentInvitations,
      activeSessions: _count.sessions,
    },
  };
}

export type AdminUserDetail = NonNullable<Awaited<ReturnType<typeof getUserForAdmin>>>;
