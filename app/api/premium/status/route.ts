import { NextResponse } from "next/server";

/**
 * SahaFit is 100% free: every user is premium by default.
 * Kept so existing clients (e.g. the mobile app) that query the premium status keep working.
 */
export async function GET() {
  return NextResponse.json({ isPremium: true });
}
