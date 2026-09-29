import { z } from "zod";
import { NextResponse } from "next/server";

import { removeNativeToken, saveNativeToken } from "@/features/push/server/push.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

const tokenSchema = z.object({ token: z.string().min(10).max(4096), platform: z.enum(["android", "ios"]) });

/** This phone of the store app receives the member's notifications (its Firebase Cloud Messaging token). */
export async function POST(request: Request) {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = tokenSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  await saveNativeToken(user.id, parsed.data.token, parsed.data.platform);
  return NextResponse.json({ ok: true });
}

/** This phone stops receiving them. */
export async function DELETE(request: Request) {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = tokenSchema.pick({ token: true }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  await removeNativeToken(user.id, parsed.data.token);
  return NextResponse.json({ ok: true });
}
