import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { UserRole } from "@prisma/client";

import { AiMemberPanel } from "@/features/coach-alerts/ui/ai-member-panel";
import { UserManagePanel } from "@/features/admin/users/ui/user-manage-panel";
import { UserAvatar, UserBadges, formatAdminDate } from "@/features/admin/users/ui/user-badges";
import { CoachPanel } from "@/features/admin/users/ui/coach-panel";
import { getUserForAdmin } from "@/features/admin/users/server/admin-users";
import { displayName, protectionFor, PROTECTION_MESSAGES } from "@/features/admin/users/model/user-admin";
import { serverRequiredUser } from "@/entities/user/model/get-server-session-user";

interface AdminUserPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminUserPage({ params }: AdminUserPageProps) {
  const admin = await serverRequiredUser();
  if (admin.role !== UserRole.admin) redirect("/");

  const { id } = await params;
  const user = await getUserForAdmin(id);
  if (!user) notFound();

  const now = new Date();
  const name = displayName(user);
  const locked = protectionFor(admin, user, "role");
  const stats = [
    { label: "Séances", value: user.counts.workouts },
    { label: "Courses", value: user.counts.runs },
    { label: "Programmes créés", value: user.counts.ownedPrograms },
    { label: "Programmes suivis", value: user.counts.enrollments },
  ];

  return (
    <div className="space-y-5">
      <Link className="inline-flex items-center gap-1 text-sm font-semibold text-amber-600 hover:underline dark:text-amber-400" href="/admin/users">
        <ChevronLeft aria-hidden className="h-4 w-4" />
        Tous les inscrits
      </Link>

      <section className="rounded-3xl border border-base-300 bg-base-100 p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar className="h-14 w-14 text-base" image={user.image} name={name} />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-black sm:text-2xl">{name}</h1>
            <p className="truncate text-sm text-base-content/70">{user.email}</p>
          </div>
        </div>
        <div className="mt-3">
          <UserBadges now={now} user={user} />
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div className="flex justify-between gap-3 sm:block">
            <dt className="text-base-content/60">Inscrit le</dt>
            <dd className="font-semibold">{formatAdminDate(user.createdAt)}</dd>
          </div>
          <div className="flex justify-between gap-3 sm:block">
            <dt className="text-base-content/60">Dernière connexion</dt>
            <dd className="font-semibold">{user.lastSeenAt ? formatAdminDate(user.lastSeenAt) : "—"}</dd>
          </div>
          <div className="flex justify-between gap-3 sm:block">
            <dt className="text-base-content/60">Langue</dt>
            <dd className="font-semibold uppercase">{user.locale ?? "fr"}</dd>
          </div>
          <div className="flex min-w-0 justify-between gap-3 sm:block">
            <dt className="text-base-content/60">Identifiant</dt>
            <dd className="truncate font-mono text-xs leading-5">{user.id}</dd>
          </div>
        </dl>
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {stats.map((stat) => (
            <li className="rounded-2xl bg-base-200/70 px-3 py-2" key={stat.label}>
              <span className="block text-xl font-black tabular-nums">{stat.value}</span>
              <span className="block text-xs text-base-content/70">{stat.label}</span>
            </li>
          ))}
        </ul>
      </section>

      <CoachPanel userId={user.id} />

      <AiMemberPanel userId={user.id} />

      <UserManagePanel
        lockedReason={locked ? PROTECTION_MESSAGES[locked] : null}
        user={{
          id: user.id,
          email: user.email,
          role: user.role === "admin" ? "admin" : "user",
          accountType: user.accountType,
          emailVerified: user.emailVerified,
          isPremium: Boolean(user.isPremium),
          premiumUntil: user.premiumUntil?.toISOString() ?? null,
          coachGrant: user.coachGrant,
          banned: Boolean(user.banned),
          banReason: user.banReason,
          banExpires: user.banExpires?.toISOString() ?? null,
          ownedPrograms: user.counts.ownedPrograms,
          aiCredits: user.aiCredits,
        }}
      />
    </div>
  );
}
