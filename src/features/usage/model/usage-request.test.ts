import { describe, expect, it } from "vitest";

import { isCountedUserAgent, isSameOriginRequest, usageCountSchema } from "./usage-request";

const CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

describe("isCountedUserAgent", () => {
  it("counts a person's browser", () => {
    expect(isCountedUserAgent(CHROME)).toBe(true);
    expect(isCountedUserAgent(SAFARI)).toBe(true);
  });

  it("never counts the store apps", () => {
    expect(isCountedUserAgent(`${SAFARI} SahaFitApp/ios SahaFitBuild/7`)).toBe(false);
    expect(isCountedUserAgent(`${CHROME} SahaFitApp/android`)).toBe(false);
  });

  it("skips robots, link previews, headless browsers and HTTP tools", () => {
    for (const agent of [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
      "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
      "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0 Mobile Safari/537.36 Chrome-Lighthouse",
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/129.0 Safari/537.36",
      "curl/8.4.0",
      "python-requests/2.31",
      "node-fetch/1.0",
    ]) {
      expect(isCountedUserAgent(agent)).toBe(false);
    }
    expect(isCountedUserAgent("")).toBe(false);
    expect(isCountedUserAgent(null)).toBe(false);
  });
});

describe("isSameOriginRequest", () => {
  const trusted = ["https://saha-fit.com", "https://www.saha-fit.com"];
  const headers = (values: Record<string, string>) => new Headers(values);

  it("accepts the browser's own same-origin flag", () => {
    expect(isSameOriginRequest(headers({ "sec-fetch-site": "same-origin" }), trusted)).toBe(true);
  });

  it("accepts an Origin among the trusted ones, and nothing else", () => {
    expect(isSameOriginRequest(headers({ origin: "https://www.saha-fit.com" }), trusted)).toBe(true);
    expect(isSameOriginRequest(headers({ origin: "https://evil.example", "sec-fetch-site": "cross-site" }), trusted)).toBe(false);
    expect(isSameOriginRequest(headers({ origin: "https://saha-fit.com.evil.example" }), trusted)).toBe(false);
    expect(isSameOriginRequest(headers({ origin: "null" }), trusted)).toBe(false);
    expect(isSameOriginRequest(headers({}), trusted)).toBe(false);
  });
});

describe("usageCountSchema", () => {
  it("accepts a page's event with or without a label (any label: it is normalised when stored)", () => {
    expect(usageCountSchema.safeParse({ event: "visit", label: "direct" }).success).toBe(true);
    expect(usageCountSchema.safeParse({ event: "guest_start" }).success).toBe(true);
    expect(usageCountSchema.safeParse({ event: "paywall", label: 42 }).success).toBe(true);
  });

  it("refuses the server's own events and unknown ones", () => {
    expect(usageCountSchema.safeParse({ event: "signup", label: "email" }).success).toBe(false);
    expect(usageCountSchema.safeParse({ event: "signup_source", label: "insta" }).success).toBe(false);
    expect(usageCountSchema.safeParse({ event: "purchase" }).success).toBe(false);
    expect(usageCountSchema.safeParse({ label: "direct" }).success).toBe(false);
    expect(usageCountSchema.safeParse(null).success).toBe(false);
  });
});
