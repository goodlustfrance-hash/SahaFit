import { NextResponse } from "next/server";

import { recordConsent } from "@/features/ai-coach/server/conversations.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/** The member accepted the AI coach terms (profile used for answers, signals shared with their coach and the team). */
export async function POST() {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await recordConsent(user.id);
  return NextResponse.json({ ok: true });
}
