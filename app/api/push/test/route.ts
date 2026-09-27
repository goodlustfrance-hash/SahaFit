import { NextResponse } from "next/server";

import { sendPushToUsers } from "@/features/push/server/push.server";
import { coachAlertsText } from "@/features/coach-alerts/i18n/labels";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/** "Send a test": one notification to every device of the signed-in member, to check it arrives. */
export async function POST() {
  const user = await serverAuth();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // An API route has no locale from the URL: the member's language
  const delivered = await sendPushToUsers([user.id], {
    title: coachAlertsText(user.locale, "push_test_title"),
    body: coachAlertsText(user.locale, "push_test_body"),
    url: "/",
    tag: "sahafit-test",
  });
  return NextResponse.json({ delivered });
}
