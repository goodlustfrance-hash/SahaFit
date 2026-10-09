import { NextResponse } from "next/server";

import type { Prisma } from "@prisma/client";
import type { BellAlerts, BellFeed, NotificationsResponse } from "@/features/notifications/model/bell";

import { prisma } from "@/shared/lib/prisma";
import { bellFeed } from "@/features/notifications/server/bell.server";
import { EMPTY_BELL_FEED } from "@/features/notifications/model/bell";
import { coachSignalsAccess } from "@/features/ai-coach/server/signals.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/**
 * The header bell of every signed-in account (?locale= the page's language, else the account's): its notifications
 * and the team's announcements in that language with the unread count, for everyone; and for coaches and admins, as
 * before, the latest alerts about their students (all members for admins) and how many are still to handle. A coach
 * without a coach plan in force gets none, only `locked` (the bell offers the coach plans).
 */
export async function GET(request: Request) {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const locale = new URL(request.url).searchParams.get("locale") || user.locale;
  const [alerts, feed] = await Promise.all([
    alertsFor(user),
    // The alerts and the release notes stay in the bell even when this part cannot be read
    bellFeed(user.id, locale).catch((error): BellFeed => {
      console.error("[notifications] bell feed not read", error instanceof Error ? error.message : error);
      return EMPTY_BELL_FEED;
    }),
  ]);
  return NextResponse.json({ ...alerts, ...feed } satisfies NotificationsResponse, { headers: { "Cache-Control": "no-store" } });
}

async function alertsFor(user: { id: string; role?: string | null }): Promise<BellAlerts> {
  const isAdmin = user.role === "admin";
  let scope: Prisma.AiSignalWhereInput = {};
  if (!isAdmin) {
    // The account type and the plan from the database: the session cookie can be days old
    const access = await coachSignalsAccess(user.id);
    if (access.status === "none") return { role: "member", open: 0, items: [] };
    if (access.status === "locked") return { role: "coach", locked: true, open: 0, href: "/coach/alerts", items: [] };
    scope = access.where;
  }
  const [open, rows] = await Promise.all([
    prisma.aiSignal.count({ where: { AND: [scope, { status: "open" }] } }),
    prisma.aiSignal.findMany({
      where: { AND: [scope, { status: { not: "resolved" } }] },
      orderBy: { updatedAt: "desc" },
      take: 8,
      select: {
        id: true,
        kind: true,
        severity: true,
        status: true,
        summary: true,
        updatedAt: true,
        user: { select: { firstName: true, lastName: true, name: true, email: true } },
      },
    }),
  ]);

  return {
    role: isAdmin ? "admin" : "coach",
    open,
    href: isAdmin ? "/admin/ai-signals" : "/coach/alerts",
    items: rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      severity: row.severity,
      status: row.status,
      summary: row.summary,
      updatedAt: row.updatedAt.toISOString(),
      member: `${row.user.firstName} ${row.user.lastName}`.trim() || row.user.name || row.user.email,
    })),
  };
}
