import { NextResponse } from "next/server";

import { prisma } from "@/shared/lib/prisma";
import { coachSignalsWhere } from "@/features/ai-coach/server/signals.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/**
 * The header bell of coaches and admins: the latest alerts about their students (all members for admins) and how many
 * are still to handle. Other members get nothing (their bell shows the app's news only).
 */
export async function GET() {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const isAdmin = user.role === "admin";
  const isCoach = (user as { accountType?: string }).accountType === "coach";
  if (!isAdmin && !isCoach) return NextResponse.json({ role: "member", open: 0, items: [] });

  const scope = isAdmin ? {} : coachSignalsWhere(user.id);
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
