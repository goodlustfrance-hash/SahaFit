/**
 * Where saha-fit.com/iphone is open, seen from the browser (the page itself is rendered on the server, which cannot tell
 * an iPad from a Mac nor a home-screen window from Safari):
 * - installed: SahaFit opened from its home-screen icon (standalone window);
 * - other-browser: an iPhone or iPad browser that is not Safari, or an app's built-in browser (Instagram, Facebook…),
 *   which cannot always add the site to the home screen;
 * - safari: Safari on an iPhone or iPad, ready for the steps;
 * - not-ios: anything else (a computer, an Android phone).
 */
export type HomeScreenStatus = "installed" | "other-browser" | "safari" | "not-ios";

export interface BrowserFacts {
  userAgent: string;
  /** navigator.platform: iPadOS Safari says "MacIntel", like a Mac. */
  platform: string;
  maxTouchPoints: number;
  /** display-mode standalone, or Safari's own navigator.standalone. */
  standalone: boolean;
}

/** Browsers and in-app browsers of iOS that are not Safari (Safari's user agent never names them). */
const NOT_SAFARI = new RegExp(
  [
    // Other browsers: Chrome, Firefox, Edge, Opera, DuckDuckGo, Yandex, the Google app
    "CriOS",
    "FxiOS",
    "EdgiOS",
    "OPiOS",
    "OPT/",
    "DuckDuckGo",
    "YaBrowser",
    "GSA/",
    // Apps' built-in browsers
    "FBAN",
    "FBAV",
    "FB_IAB",
    "Instagram",
    "Line/",
    "Snapchat",
    "TikTok",
    "musical_ly",
    "Twitter",
    "LinkedInApp",
    "Pinterest",
  ].join("|"),
  "i",
);

export function isAppleMobile({ userAgent, platform, maxTouchPoints }: BrowserFacts): boolean {
  return /iPhone|iPad|iPod/i.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);
}

export function homeScreenStatus(facts: BrowserFacts): HomeScreenStatus {
  if (!isAppleMobile(facts)) return "not-ios";
  if (facts.standalone) return "installed";
  // An app's web view leaves "Safari/" out of its user agent
  return NOT_SAFARI.test(facts.userAgent) || !/Safari\//.test(facts.userAgent) ? "other-browser" : "safari";
}
