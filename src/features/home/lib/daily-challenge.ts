/**
 * The home page's "challenge of the day": one short, doable session per day, the same for everybody on a given day (it
 * changes at midnight UTC, so the server and the browser agree). Texts live in i18n (home.challenges.<key>).
 */
export const DAILY_CHALLENGES = [
  { key: "tabata", minutes: 4, href: "/hiit" },
  { key: "express_video", minutes: 10, href: "/hiit/videos#express" },
  { key: "run", minutes: 20, href: "/running" },
  { key: "shadow", minutes: 9, href: "/tools/bag-rounds" },
  { key: "walk", minutes: 20, href: "/hiit/videos#walking" },
  { key: "builder", minutes: 30, href: "/seance" },
  { key: "no_jump", minutes: 15, href: "/hiit/videos#low_impact" },
  // A Pilates workout of the member's level, built in the custom workout builder
  { key: "pilates", minutes: 15, href: "/seance?discipline=pilates" },
] as const;

export type DailyChallenge = (typeof DAILY_CHALLENGES)[number];

const DAY_MS = 86_400_000;

/** Challenge of the day of `now` (UTC day), with its href in `locale`. */
export function dailyChallenge(now: Date, locale: string): DailyChallenge & { localizedHref: string } {
  const day = Math.floor(now.getTime() / DAY_MS);
  const challenge = DAILY_CHALLENGES[((day % DAILY_CHALLENGES.length) + DAILY_CHALLENGES.length) % DAILY_CHALLENGES.length];
  return { ...challenge, localizedHref: `/${locale}${challenge.href}` };
}
