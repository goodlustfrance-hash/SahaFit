import { locales } from "locales/types";

/**
 * What needs an account. A visitor without one keeps the home page, the sign-up, sign-in and legal pages, the custom
 * workout with its first GUEST_EXERCISE_LIMIT exercises, and the pages of PUBLIC_PAGES; the rest of the members' sections
 * sends them to sign-up (proxy.ts). Apple guideline 5.1.1: what does not depend on an account (a timer, a technique to
 * read, a calculator) works without one; what saves personal data or is account-based stays for members.
 */
export const GUEST_EXERCISE_LIMIT = 3;

/** First segment of the path (after the locale) of the sections reserved to members. */
export const MEMBERS_ONLY_SECTIONS: readonly string[] = [
  "hiit",
  "running",
  "combat",
  "pilates",
  "programs",
  "tools",
  "statistics",
  "leaderboard",
  "profile",
  "ai-coach",
  "coach",
];

/**
 * Pages of the members' sections open to everyone (found by search engines), by section; null is the section's own page.
 * The HIIT / Tabata timer (setup, run and the summary kept on the device), the Pilates and combat pages with their
 * techniques (read-only), the guided bag rounds (the beginner level is free, the others Premium) and the calculators of
 * the tools page. Their sub-pages are not: the video sessions (/hiit/videos), the AI Chef and the other tools.
 */
export const PUBLIC_PAGES: Readonly<Record<string, readonly (string | null)[]>> = {
  hiit: [null],
  pilates: [null],
  combat: [null],
  tools: [null, "bmi-calculator", "calorie-calculator", "heart-rate-zones", "one-rep-max", "bag-rounds"],
};

/**
 * Next's own requests for a page's data: a segment prefetch ("/fr/profile.segments/_tree.segment.rsc") and the RSC
 * payload ("/fr/profile.rsc") reach proxy.ts with these suffixes, and must count as the page they belong to.
 */
const NEXT_DATA_SUFFIX = /(\.segments\/.*|\.rsc)$/;

/**
 * A request of Next for a page's data with one of these suffixes, not a page. In production Next strips ".rsc" before
 * proxy.ts, so only a segment prefetch still in its ".segments/" form is seen there.
 */
export function isNextDataPath(pathname: string): boolean {
  return NEXT_DATA_SUFFIX.test(pathname);
}

/**
 * "/fr/hiit/videos" → { locale: "fr", section: "hiit", page: "videos" }; "/hiit" (locale kept in a cookie) →
 * { locale: null, section: "hiit", page: null }.
 */
export function splitLocalePath(pathname: string): { locale: string | null; section: string | null; page: string | null } {
  const [first = null, second = null, third = null] = pathname.replace(NEXT_DATA_SUFFIX, "").split("/").filter(Boolean);
  if (first && (locales as readonly string[]).includes(first)) return { locale: first, section: second, page: third };
  return { locale: null, section: first, page: second };
}

export function isMembersOnlyPath(pathname: string): boolean {
  const { section, page } = splitLocalePath(pathname);
  if (section === null || !MEMBERS_ONLY_SECTIONS.includes(section)) return false;
  return !(PUBLIC_PAGES[section] ?? []).includes(page);
}

/** Sign-up page that brings the visitor back to `path` once their account exists ("from=members" shows why). */
export function membersSignUpHref(locale: string, path: string): string {
  return `/${locale}/auth/signup?${new URLSearchParams({ redirect: path, from: "members" })}`;
}

/**
 * Link previews of messaging apps and social networks (not search engines): they may read a program's page without an
 * account, so a coach's shared link shows its title and picture. The person who opens the link still signs up.
 */
const LINK_PREVIEW_BOTS = new RegExp(
  [
    "facebookexternalhit",
    "Facebot",
    "WhatsApp",
    "Twitterbot",
    "TelegramBot",
    "Slackbot",
    "LinkedInBot",
    "Discordbot",
    "SkypeUriPreview",
    "Pinterestbot",
    "redditbot",
    "vkShare",
    "Viber",
  ].join("|"),
  "i",
);

export function isLinkPreviewOfProgram(pathname: string, userAgent: string | null): boolean {
  const { section, page } = splitLocalePath(pathname);
  return section === "programs" && page !== null && Boolean(userAgent && LINK_PREVIEW_BOTS.test(userAgent));
}
