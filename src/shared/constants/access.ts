import { locales } from "locales/types";

/**
 * What needs an account. A visitor without one keeps the home page, the sign-up, sign-in and legal pages, the tools page
 * with its calculators, and the custom workout with its first GUEST_EXERCISE_LIMIT exercises; the other sections send
 * them to sign-up (proxy.ts).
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

/** Pages of "tools" open to everyone (found by search engines): the tools page itself and these calculators. */
export const PUBLIC_TOOLS: readonly string[] = ["bmi-calculator", "calorie-calculator", "heart-rate-zones", "one-rep-max"];

/**
 * "/fr/hiit/videos" → { locale: "fr", section: "hiit", page: "videos" }; "/hiit" (locale kept in a cookie) →
 * { locale: null, section: "hiit", page: null }.
 */
export function splitLocalePath(pathname: string): { locale: string | null; section: string | null; page: string | null } {
  const [first = null, second = null, third = null] = pathname.split("/").filter(Boolean);
  if (first && (locales as readonly string[]).includes(first)) return { locale: first, section: second, page: third };
  return { locale: null, section: first, page: second };
}

export function isMembersOnlyPath(pathname: string): boolean {
  const { section, page } = splitLocalePath(pathname);
  if (section === "tools" && (page === null || PUBLIC_TOOLS.includes(page))) return false;
  return section !== null && MEMBERS_ONLY_SECTIONS.includes(section);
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
