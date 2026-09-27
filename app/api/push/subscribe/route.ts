import { z } from "zod";
import { NextResponse } from "next/server";

import { removeSubscription, saveSubscription } from "@/features/push/server/push.server";
import { pushSubscriptionSchema } from "@/features/push/model/push-payload";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/** This device accepts notifications for the signed-in member. */
export async function POST(request: Request) {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = pushSubscriptionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  await saveSubscription(user.id, parsed.data, request.headers.get("user-agent"));
  return NextResponse.json({ ok: true });
}

/** This device stops receiving them. */
export async function DELETE(request: Request) {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = z.object({ endpoint: z.string().max(2000) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  await removeSubscription(user.id, parsed.data.endpoint);
  return NextResponse.json({ ok: true });
}
