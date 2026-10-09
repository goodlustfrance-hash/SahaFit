import { NEWS_EMAIL_ANCHOR } from "../model/news-email";
import { NewsEmailSwitch } from "./news-email-switch";

import { getNewsEmailOptIn } from "@/features/announcements/server/news-email.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

/**
 * Profile: the member's choice to receive SahaFit's announcements by e-mail (User.newsEmailOptIn, read from the
 * database: it is not in the session, and the unsubscribe link of an e-mail may have turned it off since).
 */
export async function NewsEmailCard() {
  const user = await serverAuth();
  if (!user) return null;
  const optIn = await getNewsEmailOptIn(user.id);

  return (
    <section
      className="mt-4 scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-white/5"
      id={NEWS_EMAIL_ANCHOR}
    >
      <NewsEmailSwitch initialOptIn={optIn} />
    </section>
  );
}
