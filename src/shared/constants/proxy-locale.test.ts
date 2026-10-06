import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

import { proxy } from "../../../proxy";

const visit = (path: string, cookie?: string) =>
  proxy(new NextRequest(new URL(path, "https://saha-fit.com"), { headers: cookie ? { cookie } : {} }));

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
    expect((await visit("/tools")).headers.get("Content-Language")).toBe("fr");
  });

  it("stays the one of the last address with a language, on an address without one", async () => {
    const english = await visit("/en/tools/bmi-calculator");
    expect(english.headers.get("set-cookie")).toContain("sahafit-url-locale=en");
    expect((await visit("/auth/signup", "sahafit-url-locale=en")).headers.get("Content-Language")).toBe("en");
    // A language picked in the selector still wins
    expect((await visit("/auth/signup", "sahafit-url-locale=en; sahafit-locale=es")).headers.get("Content-Language")).toBe("es");
  });

  it("stays the one the visitor picked in the selector", async () => {
    const response = await visit("/en/tools/bmi-calculator", "sahafit-locale=es");
    expect(response.headers.get("location")).toMatch(/\/tools\/bmi-calculator$/);
  });
});
