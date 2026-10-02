import path from "path";

import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement, Fragment, type ReactNode } from "react";

import { getLocalizedMdx, readLocalizedMdxSource } from "./load-mdx";

const mocks = vi.hoisted(() => ({ files: new Map<string, string>(), errors: new Map<string, string>(), reads: [] as string[] }));

// content/<slug>/<locale>.mdx as a map: a missing entry answers ENOENT like the real disk
vi.mock("fs/promises", () => ({
  readFile: async (filePath: string) => {
    mocks.reads.push(filePath);
    const code = mocks.errors.get(filePath) ?? (mocks.files.has(filePath) ? null : "ENOENT");
    if (code) throw Object.assign(new Error(`${code}: ${filePath}`), { code });
    return mocks.files.get(filePath);
  },
}));
vi.mock("next-mdx-remote/rsc", () => ({ compileMDX: async ({ source }: { source: string }) => ({ content: `compiled:${source}`, frontmatter: {} }) }));

const file = (slug: string, locale: string) => path.join(process.cwd(), "content", slug, `${locale}.mdx`);
const html = (content: ReactNode) => renderToStaticMarkup(createElement(Fragment, null, content));

beforeEach(() => {
  mocks.files = new Map([
    [file("terms", "fr"), "# CGU"],
    [file("terms", "en"), "# Terms"],
  ]);
  mocks.errors = new Map();
  mocks.reads = [];
});

describe("readLocalizedMdxSource", () => {
  it("reads the file of the locale when it exists", async () => {
    expect(await readLocalizedMdxSource("terms", "fr")).toEqual({ source: "# CGU", locale: "fr" });
    expect(mocks.reads).toEqual([file("terms", "fr")]);
  });

  it("falls back to English when the locale has no translation (ex: ar)", async () => {
    expect(await readLocalizedMdxSource("terms", "ar")).toEqual({ source: "# Terms", locale: "en" });
    expect(mocks.reads).toEqual([file("terms", "ar"), file("terms", "en")]);
  });

  it("does not fall back on any other error", async () => {
    mocks.errors.set(file("terms", "fr"), "EACCES");
    await expect(readLocalizedMdxSource("terms", "fr")).rejects.toMatchObject({ code: "EACCES" });
    expect(mocks.reads).toEqual([file("terms", "fr")]);
  });

  it("still throws for a page without an English file, reading it once", async () => {
    await expect(readLocalizedMdxSource("unknown-page", "ar")).rejects.toMatchObject({ code: "ENOENT" });
    await expect(readLocalizedMdxSource("unknown-page", "en")).rejects.toMatchObject({ code: "ENOENT" });
    expect(mocks.reads).toEqual([file("unknown-page", "ar"), file("unknown-page", "en"), file("unknown-page", "en")]);
  });
});

describe("getLocalizedMdx", () => {
  it("returns the compiled text as is when the locale has its translation", async () => {
    expect(html(await getLocalizedMdx("terms", "fr"))).toBe("compiled:# CGU");
    expect(html(await getLocalizedMdx("terms", "en"))).toBe("compiled:# Terms");
  });

  it("marks the English fallback as English and left to right inside the rtl Arabic page", async () => {
    expect(html(await getLocalizedMdx("terms", "ar"))).toBe("<div lang=\"en\" dir=\"ltr\">compiled:# Terms</div>");
  });
});
