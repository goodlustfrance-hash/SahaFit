"use server";

import { headers } from "next/headers";
import { UserRole, ProgramVisibility } from "@prisma/client";

import { ProgramWithStats, ProgramWithFullDetails } from "../types/program.types";
import { assertCanEditProgram } from "../lib/program-permissions";

import { prisma } from "@/shared/lib/prisma";
import { auth } from "@/features/auth/lib/better-auth";


export async function getPrograms(visibility?: ProgramVisibility): Promise<ProgramWithStats[]> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  // TODO: middleware or layout
  if (!session || session.user?.role !== UserRole.admin) {
    throw new Error("Unauthorized");
  }

  // The catalogue only (programs without an owner): the programs members generate and coaches build are theirs, and
  // listing them all with their content would make the page heavier with every member. Counts only, no content.
  const programs = await prisma.program.findMany({
    where: { ownerId: null, ...(visibility ? { visibility } : {}) },
    include: {
      coaches: {
        orderBy: { order: "asc" },
      },
      weeks: { select: { sessions: { select: { _count: { select: { exercises: true } } } } } },
      _count: { select: { enrollments: true, weeks: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return programs.map(({ weeks, _count, ...program }) => ({
    ...program,
    totalEnrollments: _count.enrollments,
    totalWeeks: _count.weeks,
    totalSessions: weeks.reduce((acc, week) => acc + week.sessions.length, 0),
    totalExercises: weeks.reduce((acc, week) => acc + week.sessions.reduce((sessAcc, session) => sessAcc + session._count.exercises, 0), 0),
  }));
}

export async function getProgramById(id: string): Promise<ProgramWithFullDetails | null> {
  await assertCanEditProgram(id);

  const program = await prisma.program.findUnique({
    where: { id },
    include: {
      coaches: {
        orderBy: { order: "asc" },
      },
      weeks: {
        include: {
          sessions: {
            include: {
              exercises: {
                include: {
                  exercise: {
                    include: {
                      attributes: {
                        include: {
                          attributeName: true,
                          attributeValue: true,
                        },
                      },
                    },
                  },
                  suggestedSets: {
                    orderBy: { setIndex: "asc" },
                  },
                },
                orderBy: { order: "asc" },
              },
            },
            orderBy: { sessionNumber: "asc" },
          },
        },
        orderBy: { weekNumber: "asc" },
      },
    },
  });

  return program;
}
