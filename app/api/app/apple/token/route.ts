import { z } from "zod";
import { NextResponse } from "next/server";

import { keepAppleRefreshToken } from "@/features/auth/server/apple-tokens.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({ code: z.string().min(10).max(4096) });

/**
 * POST /api/app/apple/token { code } — the iOS app, right after a Sign in with Apple: the one-time authorization code is
 * traded for the refresh token that deleting the account revokes (apple-tokens.server.ts). 200 { result } in every
 * case the member can do nothing about (key not set up, code refused); 401 not signed in, 400 bad body.
 */
export async function POST(request: Request) {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    const result = await keepAppleRefreshToken(user.id, parsed.data.code);
    return NextResponse.json({ result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[auth] Apple token exchange", error);
    return NextResponse.json({ result: "refused" }, { headers: { "Cache-Control": "no-store" } });
  }
}
