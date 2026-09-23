import { NextRequest, NextResponse } from "next/server";

import { getMobileCompatibleSession } from "@/shared/api/mobile-auth";
import { syncWorkoutSessionForUser, WorkoutSessionError } from "@/features/workout-session/lib/workout-session.server";
import { workoutSessionSyncSchema } from "@/features/workout-session/lib/workout-session-sync.schema";

export async function POST(request: NextRequest) {
  try {
    const session = await getMobileCompatibleSession(request);

    if (!session?.user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);

    if (!body?.session) {
      return NextResponse.json({ error: "Session data is required" }, { status: 400 });
    }

    const parsed = workoutSessionSyncSchema.safeParse(body.session);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_INPUT", details: parsed.error.issues.map((issue) => issue.path.join(".")) },
        { status: 400 },
      );
    }

    // The owner is always the authenticated user: a userId in the body is ignored
    const data = await syncWorkoutSessionForUser(session.user.id, parsed.data);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (error instanceof WorkoutSessionError) {
      if (error.code === "EXERCISES_NOT_FOUND") {
        return NextResponse.json({ error: `Exercises not found: ${error.details.join(", ")}` }, { status: 400 });
      }
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    console.error("Error in workout session sync:", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
