import { preferredLocale } from "@/shared/constants/locale-preference";

/**
 * Where the "Recevoir les nouveautés par e-mail" switch lives (the profile, NewsEmailCard) and what the unsubscribe
 * page says (app/[locale]/(app)/unsubscribed). The unsubscribe link itself is in announcements/server/news-email.server.ts.
 */

/** The switch's anchor on the profile page */
export const NEWS_EMAIL_ANCHOR = "nouveautes";

/** The profile, scrolled to the switch: where a member turns the e-mails back on (or off) */
export function newsEmailSettingPath(locale: string | null | undefined): string {
  return `/${preferredLocale(locale)}/profile#${NEWS_EMAIL_ANCHOR}`;
}

/**
 * The outcome the unsubscribe link sent (?status=ok|invalid). Anything else reads as "invalid": the page never says
 * a member was unsubscribed unless the link did it.
 */
export function unsubscribedStatus(raw: string | string[] | undefined): "ok" | "invalid" {
  return raw === "ok" ? "ok" : "invalid";
}
