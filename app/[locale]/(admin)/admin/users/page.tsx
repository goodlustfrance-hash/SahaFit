import { redirect } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import { UserRole } from "@prisma/client";

import { cn } from "@/shared/lib/utils";
import { UserAvatar, UserBadges, formatAdminDate } from "@/features/admin/users/ui/user-badges";
import { listUsersForAdmin } from "@/features/admin/users/server/admin-users";
import { displayName, parseUserFilter, USER_FILTER_LABELS, USER_FILTERS, type UserFilter } from "@/features/admin/users/model/user-admin";
import { serverRequiredUser } from "@/entities/user/model/get-server-session-user";

interface AdminUsersPageProps {
  searchParams: Promise<{ q?: string; filter?: string; page?: string }>;
}

function listHref({ q, filter, page }: { q: string; filter: UserFilter; page?: number }) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (filter !== "all") params.set("filter", filter);
  if (page && page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/admin/users${query ? `?${query}` : ""}`;
}

export default async function AdminUsersPage({ searchParams }: AdminUsersPageProps) {
  const admin = await serverRequiredUser();
  if (admin.role !== UserRole.admin) redirect("/");

  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 100);
  const filter = parseUserFilter(params.filter);
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const { users, total, pages, counts } = await listUsersForAdmin({ query: q, filter, page });
  const now = new Date();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Inscrits</h1>
          <p className="text-sm text-base-content/70">
            {counts.all} compte{counts.all > 1 ? "s" : ""} · {counts.new} cette semaine. Touche un compte pour changer son rôle, son accès, le
            bannir ou le supprimer.
          </p>
        </div>
        {/* A plain link: the route answers with a CSV file that the browser downloads */}
        <a className="btn btn-outline btn-sm gap-2" href="/api/admin/users/export">
          <Download aria-hidden className="h-4 w-4" />
          Exporter (CSV)
        </a>
      </div>

      <form action="/admin/users" className="flex gap-2" method="get">
        {filter !== "all" && <input name="filter" type="hidden" value={filter} />}
        <label className="input input-bordered flex min-w-0 flex-1 items-center gap-2">
          <Search aria-hidden className="h-4 w-4 flex-none opacity-60" />
          <input className="min-w-0 grow" defaultValue={q} name="q" placeholder="Nom ou e-mail" type="search" />
        </label>
        <button className="btn btn-primary" type="submit">
          Chercher
        </button>
      </form>

      <nav aria-label="Filtres" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {USER_FILTERS.map((key) => (
          <Link
            aria-current={key === filter ? "page" : undefined}
            className={cn(
              "inline-flex flex-none items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors",
              key === filter
                ? "border-amber-500 bg-amber-500 text-amber-950"
                : "border-base-300 bg-base-100 text-base-content/80 hover:border-amber-400",
            )}
            href={listHref({ q, filter: key })}
            key={key}
          >
            {USER_FILTER_LABELS[key]}
            <span className="tabular-nums opacity-70">{counts[key]}</span>
          </Link>
        ))}
      </nav>

      {q && (
        <p className="text-sm text-base-content/70">
          {total} résultat{total > 1 ? "s" : ""} pour « {q} »
        </p>
      )}

      {users.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-base-300 p-8 text-center text-base-content/60">Aucun compte ne correspond.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-2">
          {users.map((user) => {
            const name = displayName(user);
            return (
              <li key={user.id}>
                <Link
                  className="flex min-w-0 items-center gap-3 rounded-2xl border border-base-300 bg-base-100 p-3 transition-colors hover:border-amber-400 hover:bg-amber-50/40 dark:hover:bg-amber-500/5"
                  href={`/admin/users/${user.id}`}
                >
                  <UserAvatar image={user.image} name={name} />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block truncate font-bold">{name}</span>
                    <span className="block truncate text-sm text-base-content/70">{user.email}</span>
                    <UserBadges now={now} user={user} />
                    <span className="block text-xs text-base-content/60">
                      Inscrit le {formatAdminDate(user.createdAt)} · {user.workouts} séance{user.workouts > 1 ? "s" : ""}
                      {user.runs > 0 && ` · ${user.runs} course${user.runs > 1 ? "s" : ""}`}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="h-5 w-5 flex-none opacity-40" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between gap-2">
          {page > 1 ? (
            <Link className="btn btn-sm gap-1" href={listHref({ q, filter, page: page - 1 })}>
              <ChevronLeft aria-hidden className="h-4 w-4" />
              Précédent
            </Link>
          ) : (
            <span />
          )}
          <span className="text-sm text-base-content/70">
            Page {page} / {pages}
          </span>
          {page < pages ? (
            <Link className="btn btn-sm gap-1" href={listHref({ q, filter, page: page + 1 })}>
              Suivant
              <ChevronRight aria-hidden className="h-4 w-4" />
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
