import { describe, expect, it } from "vitest";

import { homeScreenStatus } from "./home-screen-status";

import type { BrowserFacts } from "./home-screen-status";

const SAFARI_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const CHROME_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/129.0.6668.69 Mobile/15E148 Safari/604.1";
const INSTAGRAM_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0.0 (iPhone15,2; iOS 18_0; fr_FR)";
const WEB_VIEW_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const SAFARI_IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36";

const facts = (userAgent: string, more: Partial<BrowserFacts> = {}): BrowserFacts => ({
  userAgent,
  platform: /iPhone/.test(userAgent) ? "iPhone" : "MacIntel",
  maxTouchPoints: /iPhone/.test(userAgent) ? 5 : 0,
  standalone: false,
  ...more,
});

describe("homeScreenStatus", () => {
  it("is ready for the steps in Safari on an iPhone, and on an iPad that calls itself a Mac", () => {
    expect(homeScreenStatus(facts(SAFARI_IPHONE))).toBe("safari");
    expect(homeScreenStatus(facts(SAFARI_IPAD, { maxTouchPoints: 5 }))).toBe("safari");
  });

  it("says it is done once SahaFit runs from its home-screen icon", () => {
    expect(homeScreenStatus(facts(SAFARI_IPHONE, { standalone: true }))).toBe("installed");
    expect(homeScreenStatus(facts(WEB_VIEW_IPHONE, { standalone: true }))).toBe("installed");
  });

  it("sends other iPhone browsers and the apps' built-in browsers to Safari", () => {
    expect(homeScreenStatus(facts(CHROME_IPHONE))).toBe("other-browser");
    expect(homeScreenStatus(facts(INSTAGRAM_IPHONE))).toBe("other-browser");
    expect(homeScreenStatus(facts(WEB_VIEW_IPHONE))).toBe("other-browser");
  });

  it("leaves computers and Android phones to the page's own notes", () => {
    expect(homeScreenStatus(facts(SAFARI_IPAD))).toBe("not-ios");
    expect(homeScreenStatus(facts(CHROME_ANDROID, { platform: "Linux armv8l", maxTouchPoints: 5 }))).toBe("not-ios");
    expect(homeScreenStatus(facts(CHROME_ANDROID, { platform: "Linux armv8l", maxTouchPoints: 5, standalone: true }))).toBe("not-ios");
  });
});
