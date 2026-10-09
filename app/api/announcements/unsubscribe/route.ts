import { NextResponse } from "next/server";

import { unsubscribeConfirmationPath, unsubscribeFromNews } from "@/features/announcements/server/news-email.server";

/**
 * The unsubscribe link of the announcement e-mails (no account needed: the signed token names the member).
 * GET: the member clicked it; the e-mails are turned off and the confirmation page opens (/<locale>/unsubscribed).
 * POST: the mailbox's own "Unsubscribe" button (RFC 8058 one-click, List-Unsubscribe-Post); answered without a page.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const { status, locale } = await unsubscribeFromNews(url.searchParams.get("token"));
  return NextResponse.redirect(new URL(unsubscribeConfirmationPath(locale, status), url), 303);
}

export async function POST(request: Request) {
  const { status } = await unsubscribeFromNews(new URL(request.url).searchParams.get("token"));
  return NextResponse.json({ ok: status === "ok" }, { status: status === "ok" ? 200 : 400 });
}
