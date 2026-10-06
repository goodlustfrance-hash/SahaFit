import Link from "next/link";
import { Dumbbell } from "lucide-react";
import { ProgramVisibility } from "@prisma/client";

import { displayName } from "../model/user-admin";

import { prisma } from "@/shared/lib/prisma";
import { countStudents } from "@/features/coach/model/coach-seats";
import { getAccess } from "@/features/billing/server/access.server";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });

/** Enough rows for any coach today; the totals above the lists stay exact. */
const MAX_ROWS = 200;

interface Student {
  id: string;
  name: string;
  email: string;
  programs: { title: string; completedSessions: number; enrolledAt: Date; completedAt: Date | null }[];
}

/**
 * Admin page of an account: the programs it created, the members who follow them (their students, for a coach) and the
 * invitations not answered yet, with the seats of the coach plan.
 */
export async function CoachPanel({ userId }: { userId: string }) {
  const [programs, enrollments, invitations, enrolledCount, invitationCount, seats, access, blockedBy] = await Promise.all([
    prisma.program.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: "desc" },
      take: MAX_ROWS,
      select: {
        id: true,
        slug: true,
        title: true,
        visibility: true,
        isActive: true,
        durationWeeks: true,
        sessionsPerWeek: true,
        createdAt: true,
        _count: { select: { enrollments: { where: { userId: { not: userId } } }, invitations: true } },
      },
    }),
    prisma.userProgramEnrollment.findMany({
      where: { program: { ownerId: userId }, userId: { not: userId } },
      orderBy: { enrolledAt: "desc" },
      take: MAX_ROWS,
      select: {
        enrolledAt: true,
        completedAt: true,
        completedSessions: true,
        program: { select: { title: true } },
        user: { select: { id: true, email: true, name: true, firstName: true, lastName: true } },
      },
    }),
    prisma.programInvitation.findMany({
      where: { coachId: userId },
      orderBy: { createdAt: "desc" },
      take: MAX_ROWS,
      select: { id: true, email: true, createdAt: true, program: { select: { title: true } } },
    }),
    prisma.userProgramEnrollment.count({ where: { program: { ownerId: userId }, userId: { not: userId } } }),
    prisma.programInvitation.count({ where: { coachId: userId } }),
    countStudents(userId),
    getAccess(userId),
    // Members who blocked this account (coach-blocks.ts): a sign worth a look before banning
    prisma.coachBlock.count({ where: { coachId: userId } }),
  ]);

  if (programs.length === 0 && invitations.length === 0) return null;

  const students = new Map<string, Student>();
  for (const enrollment of enrollments) {
    const student = students.get(enrollment.user.id) ?? {
      id: enrollment.user.id,
      name: displayName(enrollment.user),
      email: enrollment.user.email,
      programs: [],
    };
    student.programs.push({
      title: enrollment.program.title,
      completedSessions: enrollment.completedSessions,
      enrolledAt: enrollment.enrolledAt,
      completedAt: enrollment.completedAt,
    });
    students.set(student.id, student);
  }

  const seatsText =
    access.coachPlan === null
      ? "pas de formule Coach en cours"
      : access.maxStudents === null
        ? `${seats} élève${seats > 1 ? "s" : ""}, sans limite`
        : `${seats} / ${access.maxStudents} places`;

  return (
    <section className="rounded-3xl border border-base-300 bg-base-100 p-4 sm:p-5">
      <h2 className="mb-1 flex items-center gap-2 text-lg font-black">
        <Dumbbell aria-hidden className="h-5 w-5 text-amber-500" />
        Programmes et élèves
      </h2>
      <p className="text-xs text-base-content/60">
        Élèves : {seatsText} (inscrits et invitations en attente).
      </p>
      {blockedBy > 0 && (
        <p className="mt-1 text-xs font-semibold text-red-700 dark:text-red-300">
          Bloqué par {blockedBy} membre{blockedBy > 1 ? "s" : ""}.
        </p>
      )}

      <h3 className="mt-4 text-sm font-black uppercase tracking-wide text-base-content/60">Programmes créés ({programs.length})</h3>
      <ul className="mt-2 divide-y divide-base-300">
        {programs.map((program) => {
          const online = program.visibility === ProgramVisibility.PUBLISHED && program.isActive;
          return (
            <li className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2" key={program.id}>
              <span className="min-w-0">
                {online ? (
                  <Link className="font-semibold text-amber-600 hover:underline dark:text-amber-400" href={`/programs/${program.slug}`}>
                    {program.title}
                  </Link>
                ) : (
                  <span className="font-semibold">{program.title}</span>
                )}
                <span className="block text-xs text-base-content/60">
                  {program.durationWeeks} sem. · {program.sessionsPerWeek} séances/sem. · créé le {dateFormat.format(program.createdAt)}
                  {!online && " · hors ligne"}
                </span>
                {/* The admin editor of this program: put it back to draft (out of sight) or change it, e.g. after a report */}
                <Link className="text-xs font-semibold text-amber-600 hover:underline dark:text-amber-400" href={`/admin/programs/${program.id}/edit`}>
                  Gérer (brouillon, contenu)
                </Link>
              </span>
              <span className="text-xs font-semibold text-base-content/70">
                {program._count.enrollments} inscrit{program._count.enrollments > 1 ? "s" : ""}
                {program._count.invitations > 0 && ` · ${program._count.invitations} en attente`}
              </span>
            </li>
          );
        })}
      </ul>

      <h3 className="mt-4 text-sm font-black uppercase tracking-wide text-base-content/60">
        Membres inscrits ({students.size}
        {enrolledCount > enrollments.length && `, ${enrolledCount} inscriptions dont ${enrollments.length} affichées`})
      </h3>
      {students.size === 0 ? (
        <p className="mt-2 text-sm text-base-content/70">Personne ne suit encore ses programmes.</p>
      ) : (
        <ul className="mt-2 divide-y divide-base-300">
          {[...students.values()].map((student) => (
            <li className="min-w-0 py-2" key={student.id}>
              <Link className="font-semibold text-amber-600 hover:underline dark:text-amber-400" href={`/admin/users/${student.id}`}>
                {student.name}
              </Link>
              <span className="block truncate text-xs text-base-content/60">{student.email}</span>
              <ul className="mt-1 space-y-0.5 text-xs text-base-content/80">
                {student.programs.map((program) => (
                  <li key={`${program.title}-${program.enrolledAt.toISOString()}`}>
                    {program.title} · depuis le {dateFormat.format(program.enrolledAt)} · {program.completedSessions} séance
                    {program.completedSessions > 1 ? "s" : ""} faite{program.completedSessions > 1 ? "s" : ""}
                    {program.completedAt && " · terminé"}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      {invitations.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-black uppercase tracking-wide text-base-content/60">
            Invitations sans réponse ({invitationCount})
          </h3>
          <ul className="mt-2 divide-y divide-base-300">
            {invitations.map((invitation) => (
              <li className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 py-2 text-sm" key={invitation.id}>
                <span className="min-w-0 truncate">{invitation.email}</span>
                <span className="text-xs text-base-content/60">
                  {invitation.program.title} · le {dateFormat.format(invitation.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
