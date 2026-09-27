import type { AiSignalKind, AiSignalStatus, Prisma } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { coachSignalsWhere, signalListSelect } from "@/features/ai-coach/server/signals.server";
import { AI_SIGNAL_KINDS } from "@/features/ai-coach/model/signals";

export const SIGNAL_FILTERS = ["open", "acknowledged", "resolved", "all"] as const;
export type SignalFilter = (typeof SIGNAL_FILTERS)[number];

export function parseSignalFilter(value: string | undefined): SignalFilter {
  return SIGNAL_FILTERS.includes(value as SignalFilter) ? (value as SignalFilter) : "open";
}

export function parseSignalKind(value: string | undefined): AiSignalKind | null {
  return AI_SIGNAL_KINDS.includes(value as AiSignalKind) ? (value as AiSignalKind) : null;
}

const statusWhere = (filter: SignalFilter): Prisma.AiSignalWhereInput => (filter === "all" ? {} : { status: filter as AiSignalStatus });

/** The alerts as the list shows them: dates as ISO strings (client component), newest activity first. */
async function listSignals(where: Prisma.AiSignalWhereInput) {
  const rows = await prisma.aiSignal.findMany({ where, select: signalListSelect, orderBy: { updatedAt: "desc" }, take: 100 });
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    severity: row.severity,
    audience: row.audience,
    summary: row.summary,
    excerpt: row.excerpt,
    occurrences: row.occurrences,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    member: {
      id: row.user.id,
      email: row.user.email,
      name: `${row.user.firstName} ${row.user.lastName}`.trim() || row.user.name || row.user.email,
    },
    handledBy: row.handledBy ? `${row.handledBy.firstName} ${row.handledBy.lastName}`.trim() || row.handledBy.name : null,
  }));
}

export type SignalItem = Awaited<ReturnType<typeof listSignals>>[number];

export function listSignalsForCoach(coachId: string, filter: SignalFilter) {
  return listSignals({ AND: [coachSignalsWhere(coachId), statusWhere(filter)] });
}

export function listSignalsForAdmin(filter: SignalFilter, kind: AiSignalKind | null) {
  return listSignals({ AND: [statusWhere(filter), kind ? { kind } : {}] });
}

export function countOpenSignalsForCoach(coachId: string) {
  return prisma.aiSignal.count({ where: { AND: [coachSignalsWhere(coachId), { status: "open" }] } });
}

export async function countSignalsForAdmin() {
  const [open, urgent] = await Promise.all([
    prisma.aiSignal.count({ where: { status: "open" } }),
    prisma.aiSignal.count({ where: { status: "open", severity: "urgent" } }),
  ]);
  return { open, urgent };
}
