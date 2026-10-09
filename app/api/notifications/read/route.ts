import { NextResponse } from "next/server";

import { markBellRead } from "@/features/notifications/server/bell.server";
import { markReadSchema } from "@/features/notifications/model/bell";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/**
 * The bell marks what the member saw: { all: true } when it is opened (every notification and announcement), or
 * { notificationIds, announcementIds } for the items opened. Only the member's own notifications change.
 */
export async function POST(request: Request) {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = markReadSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  await markBellRead(user.id, parsed.data);
  return NextResponse.json({ ok: true });
}
