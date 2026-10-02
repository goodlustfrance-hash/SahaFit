import { NextResponse } from "next/server";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { coachSignalsAccess } from "@/features/ai-coach/server/signals.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/**
 * The header bell of coaches and admins: the latest alerts about their students (all members for admins) and how many
 * are still to handle. A coach without a coach plan in force gets none, only `locked` (the bell offers the coach plans).
 * Other members get nothing (their bell shows the app's news only).
 */
export async function GET() {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const isAdmin = user.role === "admin";
  let scope: Prisma.AiSignalWhereInput = {};
  if (!isAdmin) {
    // The account type and the plan from the database: the session cookie can be days old
    const access = await coachSignalsAccess(user.id);
    if (access.status === "none") return NextResponse.json({ role: "member", open: 0, items: [] });
    if (access.status === "locked") {
      return NextResponse.json(
        { role: "coach", locked: true, open: 0, href: "/coach/alerts", items: [] },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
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

  return NextResponse.json(
    {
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
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
