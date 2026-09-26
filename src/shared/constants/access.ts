import { locales } from "locales/types";

/**
 * What needs an account. A visitor without one keeps the home page, the sign-up, sign-in and legal pages, and the
 * custom workout with its first GUEST_EXERCISE_LIMIT exercises; the other sections send them to sign-up (proxy.ts).
 */
export const GUEST_EXERCISE_LIMIT = 3;

/** First segment of the path (after the locale) of the sections reserved to members. */
export const MEMBERS_ONLY_SECTIONS: readonly string[] = [
  "hiit",
  "running",
  "combat",
  "programs",
  "tools",
  "statistics",
  "leaderboard",
  "profile",
];

/** "/fr/hiit/videos" → { locale: "fr", section: "hiit" }; "/hiit" (locale kept in a cookie) → { locale: null, section: "hiit" }. */
export function splitLocalePath(pathname: string): { locale: string | null; section: string | null } {
  const [first = null, second = null] = pathname.split("/").filter(Boolean);
  if (first && (locales as readonly string[]).includes(first)) return { locale: first, section: second };
  return { locale: null, section: first };
}

export function isMembersOnlyPath(pathname: string): boolean {
  const { section } = splitLocalePath(pathname);
  return section !== null && MEMBERS_ONLY_SECTIONS.includes(section);
}

/** Sign-up page that brings the visitor back to `path` once their account exists ("from=members" shows why). */
export function membersSignUpHref(locale: string, path: string): string {
  return `/${locale}/auth/signup?${new URLSearchParams({ redirect: path, from: "members" })}`;
}
