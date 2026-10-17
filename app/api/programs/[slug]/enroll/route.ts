import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/shared/lib/prisma";
import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { notBannedOwnerWhere } from "@/features/programs/lib/banned-owner";
import { notifyInvitationAnswered } from "@/features/coach/server/coach-notifications.server";
import { normalizeEmail } from "@/features/coach/model/program-invitations";
import { programEnrollGate } from "@/features/billing/server/program-access.server";

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;

    const session = await getMobileCompatibleSession(req);

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }

    const userId = session.user.id;

    // A banned coach's program is not found, as on its page
    const program = await prisma.program.findUnique({
      where: { slug, AND: [notBannedOwnerWhere(new Date())] },
      select: { id: true, slug: true, title: true, participantCount: true, ownerId: true, level: true },
    });

    if (!program) {
      return NextResponse.json({ error: "Program not found", code: "NOT_FOUND" }, { status: 404 });
    }

    // Check if already enrolled
    const existingEnrollment = await prisma.userProgramEnrollment.findUnique({
      where: { userId_programId: { userId, programId: program.id } },
    });

    if (existingEnrollment) {
      return NextResponse.json({
        enrollment: existingEnrollment,
        isNew: false,
        totalEnrollments: program.participantCount,
      });
    }

    // A coach's program: the member's yes to that coach, after reading the consent text ({ acceptCoach: true })
    const body = (await req.json().catch(() => null)) as { acceptCoach?: unknown } | null;
    const gate = await programEnrollGate(userId, program, { coachConsent: body?.acceptCoach === true, email: session.user.email });
    if (gate === "needs_consent") {
      return NextResponse.json({ error: "The member must accept the coach first", code: "COACH_CONSENT_REQUIRED" }, { status: 409 });
    }
    if (gate === "blocked") return NextResponse.json({ error: "Coach blocked by the member", code: "COACH_BLOCKED" }, { status: 403 });
    // Premium catalogue program, or a coach without a free seat (402: the app shows the offers)
    if (gate !== "ok") {
      return NextResponse.json(
        { error: gate === "premium" ? "Premium required" : "Coach student limit reached", code: gate === "premium" ? "PREMIUM_REQUIRED" : "COACH_FULL" },
        { status: 402 },
      );
    }

    // Create enrollment + increment participant count
    const enrollment = await prisma.userProgramEnrollment.create({
      data: { userId, programId: program.id },
    });
    // An invitation to this program is answered by joining it: it no longer waits in the coach's list, and the coach is
    // told it was accepted (only by the request that removed it), as on the website (enroll-program.action.ts)
    if (program.ownerId && session.user.email) {
      const { count } = await prisma.programInvitation.deleteMany({
        where: { programId: program.id, email: normalizeEmail(session.user.email) },
      });
      if (count > 0) {
        await notifyInvitationAnswered(session.user, "accepted", {
          coachId: program.ownerId,
          program: { id: program.id, slug: program.slug, title: program.title },
        });
      }
    }

    const updatedProgram = await prisma.program.update({
      where: { id: program.id },
      data: { participantCount: { increment: 1 } },
      select: { participantCount: true },
    });

    return NextResponse.json({
      enrollment,
      isNew: true,
      totalEnrollments: updatedProgram.participantCount,
    });
  } catch (error) {
    console.error("Error enrolling in program:", error);

    if (error instanceof Error && error.message === "User not found") {
      return NextResponse.json({ error: "User not found", code: "USER_NOT_FOUND" }, { status: 404 });
    }

    return NextResponse.json({ error: "Failed to enroll in program", code: "INTERNAL_ERROR" }, { status: 500 });
  }
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const session = await getMobileCompatibleSession(req);

    const { slug } = await params;

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401 });
    }

    const userId = session.user.id;

    const program = await prisma.program.findUnique({
      where: { slug },
      select: { id: true },
    });

    if (!program) {
      return NextResponse.json({ error: "Program not found", code: "NOT_FOUND" }, { status: 404 });
    }

    const enrollment = await prisma.userProgramEnrollment.findUnique({
      where: {
        userId_programId: {
          userId,
          programId: program.id,
        },
      },
    });

    return NextResponse.json({
      isEnrolled: !!enrollment,
      enrollment,
    });
  } catch (error) {
    console.error("Error checking enrollment status:", error);
    return NextResponse.json({ error: "Failed to check enrollment status", code: "INTERNAL_ERROR" }, { status: 500 });
  }
}
