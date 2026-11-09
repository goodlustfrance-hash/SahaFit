import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

import { proxy } from "../../../proxy";

const visit = (path: string, cookie?: string, headers: Record<string, string> = {}, method = "GET") =>
  proxy(new NextRequest(new URL(path, "https://saha-fit.com"), { method, headers: cookie ? { ...headers, cookie } : headers }));

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const english = { "accept-language": "en-US,en;q=0.9" };
const app = (acceptLanguage: string) => ({ "user-agent": `${IPHONE} SahaFitApp/ios`, "accept-language": acceptLanguage });

describe("the language of a page", () => {
  it("is the one of the address for a visitor who chose none (shared links, search engines)", async () => {
    for (const [path, language] of [
      ["/en/tools/bmi-calculator", "en"],
      ["/ar/tools/one-rep-max", "ar"],
      ["/zh-CN/tools/heart-rate-zones", "zh-CN"],
    ]) {
      const response = await visit(path);
      expect({ path, redirect: response.headers.get("location") }).toEqual({ path, redirect: null });
      expect(response.headers.get("Content-Language")).toBe(language);
    }
  });

  it("is French for an address without a language", async () => {
    expect((await visit("/")).headers.get("location")).toBe("https://saha-fit.com/fr");
    expect((await visit("/tools")).headers.get("location")).toBe("https://saha-fit.com/fr/tools");
  });

  it("keeps the query of the bare domain, so a campaign link keeps its source", async () => {
    expect((await visit("/?ref=instagram")).headers.get("location")).toBe("https://saha-fit.com/fr?ref=instagram");
    expect((await visit("/?utm_source=newsletter&utm_medium=email")).headers.get("location")).toBe(
      "https://saha-fit.com/fr?utm_source=newsletter&utm_medium=email",
    );
    expect((await visit("/?ref=coach", "sahafit-locale=es")).headers.get("location")).toBe("https://saha-fit.com/es?ref=coach");
  });

  it("stays the one of the last address with a language, on an address without one", async () => {
    const english = await visit("/en/tools/bmi-calculator");
    expect(english.headers.get("set-cookie")).toContain("sahafit-url-locale=en");
    expect((await visit("/auth/signup", "sahafit-url-locale=en")).headers.get("location")).toBe("https://saha-fit.com/en/auth/signup");
    // A language picked in the selector still wins
    expect((await visit("/auth/signup", "sahafit-url-locale=en; sahafit-locale=es")).headers.get("location")).toBe(
      "https://saha-fit.com/es/auth/signup",
    );
  });

  it("stays the one the visitor picked in the selector", async () => {
    const response = await visit("/en/tools/bmi-calculator", "sahafit-locale=es");
    expect(response.headers.get("location")).toMatch(/\/tools\/bmi-calculator$/);
  });

  it("is never the browser's language on the website", async () => {
    expect((await visit("/", undefined, { ...english, "user-agent": IPHONE })).headers.get("location")).toBe("https://saha-fit.com/fr");
    expect((await visit("/tools", undefined, english)).headers.get("location")).toBe("https://saha-fit.com/fr/tools");
  });
});

describe("an address without a language on the website", () => {
  it("moves for good to the page's own address, query kept, so it is no duplicate of the French page", async () => {
    const response = await visit("/tools/bag-rounds?level=2&ref=coach");
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://saha-fit.com/fr/tools/bag-rounds?level=2&ref=coach");
    // Never kept by the browser: the target depends on the visitor's cookies
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect((await visit("/tools/bag-rounds", undefined, {}, "HEAD")).headers.get("location")).toBe(
      "https://saha-fit.com/fr/tools/bag-rounds",
    );
  });

  it("lands on a page that does not move again", async () => {
    const first = await visit("/tools/bag-rounds", "sahafit-locale=ar");
    const target = new URL(first.headers.get("location") ?? "").pathname;
    expect(target).toBe("/ar/tools/bag-rounds");
    const second = await visit(target, "sahafit-locale=ar");
    expect(second.headers.get("location")).toBeNull();
    expect(second.headers.get("Content-Language")).toBe("ar");
  });

  it("is still served in place for a Server Action, Next's data requests and the store apps", async () => {
    expect((await visit("/tools", undefined, { "next-action": "abc" }, "POST")).headers.get("location")).toBeNull();
    expect((await visit("/tools/bag-rounds.segments/_tree.segment.rsc")).headers.get("location")).toBeNull();
    expect((await visit("/tools/bag-rounds.rsc")).headers.get("location")).toBeNull();
    const android = { "user-agent": "Mozilla/5.0 (Linux; Android 15) Chrome/141.0 Mobile SahaFitApp/android" };
    const inApp = await visit("/tools/bag-rounds", undefined, android);
    expect(inApp.headers.get("location")).toBeNull();
    expect(inApp.headers.get("Content-Language")).toBe("fr");
  });

  it("still sends a visitor without a session from a members' section to sign-up", async () => {
    const response = await visit("/profile");
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe("/fr/auth/signup");
  });
});

describe("the language of a page in the store apps", () => {
  it("is the phone's language for a visitor who chose none", async () => {
    expect((await visit("/", undefined, app("en-US,en;q=0.9"))).headers.get("location")).toBe("https://saha-fit.com/en");
    expect((await visit("/", undefined, app("pt-BR"))).headers.get("location")).toBe("https://saha-fit.com/pt");
    expect((await visit("/tools", undefined, app("zh-Hans-CN"))).headers.get("Content-Language")).toBe("zh-CN");
  });

  it("comes before the language of the last address, which apps opened before this rule remember as French", async () => {
    expect((await visit("/", "sahafit-url-locale=fr", app("en-US,en;q=0.9"))).headers.get("location")).toBe("https://saha-fit.com/en");
  });

  it("is French when the phone speaks none of the app's languages", async () => {
    expect((await visit("/", undefined, app("de-DE,de;q=0.9"))).headers.get("location")).toBe("https://saha-fit.com/fr");
  });

  it("never beats a language picked in the selector, nor the one of the address", async () => {
    expect((await visit("/", "sahafit-locale=es", app("en-US,en;q=0.9"))).headers.get("location")).toBe("https://saha-fit.com/es");
    const shared = await visit("/fr/tools/bmi-calculator", undefined, app("en-US,en;q=0.9"));
    expect(shared.headers.get("location")).toBeNull();
    expect(shared.headers.get("Content-Language")).toBe("fr");
  });
});
