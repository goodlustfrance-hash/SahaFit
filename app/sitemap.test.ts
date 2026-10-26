import { describe, expect, it, vi } from "vitest";
import { locales } from "locales/types";

import sitemap from "./sitemap";

import { staticPageExists } from "@/shared/lib/test-utils/app-routes";
import { isMembersOnlyPath } from "@/shared/constants/access";

// The program pages are members-only (not read): the database stays out of the test
vi.mock("@/features/programs/actions/get-sitemap-data.action", () => ({ getSitemapData: vi.fn(async () => []) }));

const BASE = "https://saha-fit.com";

describe("sitemap", () => {
  it("lists only pages that exist, in a language, open to visitors, once each", async () => {
    const urls = (await sitemap()).map(({ url }) => url);
    expect(urls.length).toBeGreaterThan(0);
    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) {
      const { pathname, origin } = new URL(url);
      const locale = locales.find((code) => pathname === `/${code}` || pathname.startsWith(`/${code}/`));
      const pagePath = locale ? pathname.slice(locale.length + 1) : pathname;
      const found = { url, origin, locale: Boolean(locale), exists: staticPageExists(pagePath), membersOnly: isMembersOnlyPath(pathname) };
      expect(found).toEqual({ url, origin: BASE, locale: true, exists: true, membersOnly: false });
    }
  });

  it("lists the public pages of the members' sections in every language", async () => {
    const urls = (await sitemap()).map(({ url }) => url);
    for (const locale of locales) {
      for (const path of ["/hiit", "/pilates", "/combat", "/tools", "/tools/bag-rounds", "/tools/bmi-calculator", "/tools/one-rep-max"]) {
        expect(urls).toContain(`${BASE}/${locale}${path}`);
      }
    }
  });
});
