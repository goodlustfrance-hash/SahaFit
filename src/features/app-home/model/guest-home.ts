import { iosBuildAtLeast, storeAppFromUserAgent } from "@/shared/lib/native/store-app";
import { paths } from "@/shared/constants/paths";

/**
 * The first iPhone build that shows the apps' guest home. No iPhone version is published yet: builds 1.0.0 (1) to (4)
 * only exist in TestFlight, carry no build number in their user agent and must not be sent to Apple; the build sent to
 * the first review is (5) or higher (docs/app-ios.md, "Build 1.0.0 (5) ou plus récent"). So every build Apple can
 * review, and its notes with it, gets the new home, and the TestFlight builds made before it keep the old page
 * (App Store rule 2.5.19; CLAUDE.md, "iPhone App Rules").
 */
export const IOS_GUEST_HOME_BUILD = 5;

/** What a visitor without an account gets on the home page. */
export type GuestHome = "discover" | "app";

/**
 * The home of a visitor without an account, from the request's user agent: a browser keeps the website's presentation
 * page (the /decouvrir page, found by search engines); the store apps open on their own screen, a few things to use at
 * once and the way to an account (app-guest-home.tsx). The Android app (the site's APK and the Galaxy Store build)
 * gets it at once, the iPhone app from IOS_GUEST_HOME_BUILD.
 */
export function guestHomeFor(userAgent: string | null | undefined): GuestHome {
  if (storeAppFromUserAgent(userAgent) === null) return "discover";
  return iosBuildAtLeast(userAgent, IOS_GUEST_HOME_BUILD) ? "app" : "discover";
}

export type GuestHomeCardKey = "builder" | "hiit" | "bag_rounds" | "pilates" | "combat" | "tools";

/**
 * What the guest home links to, in order, as paths after the locale: only pages that open without an account (the
 * workout builder with its first exercises, and the PUBLIC_PAGES of access.ts; guest-home.test.ts checks each one).
 */
export const GUEST_HOME_CARDS: ReadonlyArray<{ key: GuestHomeCardKey; path: string }> = [
  { key: "builder", path: paths.workout },
  { key: "hiit", path: "/hiit" },
  { key: "bag_rounds", path: "/tools/bag-rounds" },
  { key: "pilates", path: "/pilates" },
  { key: "combat", path: "/combat" },
  { key: "tools", path: "/tools" },
];

/** The legal pages of the guest home, which has no footer in the apps. */
export const GUEST_HOME_LEGAL_PATHS = { terms: paths.terms, privacy: paths.privacy } as const;

/**
 * The pages of the profile's legal block in the apps, where the website's footer is hidden. The terms of sale have
 * their own version for the iPhone app and the Galaxy Store build (legal/sales/page.tsx); the account deletion is
 * already on the profile page (DeleteAccountCard).
 */
export const APP_LEGAL_PATHS = { about: "/about", terms: paths.terms, privacy: paths.privacy, sales: "/legal/sales" } as const;
