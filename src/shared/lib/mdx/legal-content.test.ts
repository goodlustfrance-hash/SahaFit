import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement, Fragment } from "react";
import { locales } from "locales/types";

import { getLocalizedMdx, readLocalizedMdxSource } from "./load-mdx";

// The real files of content/: every legal page is written in every language, none falls back to English
describe.each(["terms", "privacy-policy"])("content/%s", (slug) => {
  it.each(locales)("has its own %s file", async (locale) => {
    expect((await readLocalizedMdxSource(slug, locale)).locale).toBe(locale);
  });
});

describe("terms", () => {
  it.each(locales)("%s promises to review every report within 24 hours", async (locale) => {
    expect((await readLocalizedMdxSource("terms", locale)).source).toMatch(/\b24\b/);
  });

  it("renders the Arabic text itself, not the English one marked left to right", async () => {
    const html = renderToStaticMarkup(createElement(Fragment, null, await getLocalizedMdx("terms", "ar")));
    expect(html).toContain("<h1>شروط الاستخدام – SahaFit</h1>");
    expect(html).not.toContain("dir=\"ltr\"");
  });
});
