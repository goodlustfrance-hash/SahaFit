import { NextRequest, NextResponse } from "next/server";

import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { deleteWorkoutSessionForUser } from "@/features/workout-session/lib/workout-session.server";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { sessionId } = await params;
    // Check authentication
    const session = await getMobileCompatibleSession(request);
    if (!session?.user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    // Only the owner can delete; someone else's session is answered as not found
    const deleted = await deleteWorkoutSessionForUser(session.user.id, sessionId);
    if (!deleted) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting workout session:", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
