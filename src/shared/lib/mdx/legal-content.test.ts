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

  it.each(locales)("%s has the same 16 articles, health and safety third, and names no court of its own", async (locale) => {
    const { source } = await readLocalizedMdxSource("terms", locale);
    expect(source.match(/^## /gm)).toHaveLength(16);
    // The Workout.cool template's Mulhouse courts are gone: a consumer keeps the courts of their place of residence
    expect(source).not.toMatch(/Mulhouse|Мюлуз|米卢斯/);
    // Contact first, in the article on disputes too
    expect(source.match(/mailto:contact@saha-fit\.com/g)?.length).toBeGreaterThanOrEqual(2);
    expect(source).toMatch(/\b21\b/);
  });

  it("renders the Arabic text itself, not the English one marked left to right", async () => {
    const html = renderToStaticMarkup(createElement(Fragment, null, await getLocalizedMdx("terms", "ar")));
    expect(html).toContain("<h1>شروط الاستخدام – SahaFit</h1>");
    expect(html).not.toContain("lang=\"en\"");
  });

  it("keeps each Latin postal address of the Arabic terms in one left-to-right piece, street number first", async () => {
    // Left bare in the rtl paragraph, the leading number would show after the postcode
    const html = renderToStaticMarkup(createElement(Fragment, null, await getLocalizedMdx("terms", "ar")));
    expect(html).toContain("في <bdi dir=\"ltr\">30 N Gould St, Ste R, Sheridan, WY 82801</bdi>،");
    expect(html).toContain("في <bdi dir=\"ltr\">440 N Barranca Ave #4133, Covina, CA 91723</bdi>،");
  });

  it("keeps the postal address of the Arabic privacy policy in one left-to-right piece", async () => {
    const html = renderToStaticMarkup(createElement(Fragment, null, await getLocalizedMdx("privacy-policy", "ar")));
    expect(html).toContain("العنوان: <bdi dir=\"ltr\">30 N Gould St, Ste R, Sheridan, WY 82801</bdi>،");
  });
});
