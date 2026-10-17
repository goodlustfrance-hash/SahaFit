import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/shared/lib/prisma";
import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { notBannedOwnerWhere } from "@/features/programs/lib/banned-owner";
import { programSessionGate } from "@/features/billing/server/program-access.server";

export async function POST(request: NextRequest) {
  try {
    const session = await getMobileCompatibleSession(request);

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const body = await request.json();
    const { enrollmentId, sessionId } = body;

    if (!enrollmentId || !sessionId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Verify enrollment belongs to user. A banned coach's program is not found, as on the web
    const enrollment = await prisma.userProgramEnrollment.findFirst({
      where: { id: enrollmentId, userId, program: notBannedOwnerWhere(new Date()) },
      include: { program: true },
    });

    if (!enrollment) {
      return NextResponse.json({ error: "Enrollment not found" }, { status: 404 });
    }

    // Same rule as the web: the sessions of a Premium program need Premium, even when joined while it was free
    const gate = await programSessionGate(userId, enrollment.program);
    if (gate !== "ok") return NextResponse.json({ error: "PREMIUM_REQUIRED", locked: gate }, { status: 402 });

    // Check if session already started
    const existingProgress = await prisma.userSessionProgress.findUnique({
      where: { enrollmentId_sessionId: { enrollmentId, sessionId } },
    });

    if (existingProgress) {
      return NextResponse.json({ sessionProgress: existingProgress, isNew: false });
    }

    // Get session details
    const programSession = await prisma.programSession.findUnique({
      where: { id: sessionId },
      include: {
        week: true,
        exercises: {
          include: {
            exercise: {
              include: {
                attributes: {
                  include: { attributeName: true, attributeValue: true },
                },
              },
            },
            suggestedSets: { orderBy: { setIndex: "asc" } },
          },
          orderBy: { order: "asc" },
        },
      },
    });

    // A session of this program only
    if (!programSession || programSession.week.programId !== enrollment.programId) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    // Create session progress
    const sessionProgress = await prisma.userSessionProgress.create({
      data: { enrollmentId, sessionId },
    });

    // Update enrollment current position
    await prisma.userProgramEnrollment.update({
      where: { id: enrollmentId },
      data: {
        currentWeek: programSession.week.weekNumber,
        currentSession: programSession.sessionNumber,
      },
    });

    return NextResponse.json({
      sessionProgress,
      isNew: true,
      sessionData: programSession,
    });
  } catch (error) {
    console.error("Error starting session progress:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
