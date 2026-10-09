import { describe, expect, it } from "vitest";
import { locales } from "locales/types";

import { localizedPath } from "./localized-path";

describe("localizedPath", () => {
  it("puts the reader's language in front of a path without one", () => {
    expect(localizedPath("ar", "/programs/full-body", locales)).toBe("/ar/programs/full-body");
    expect(localizedPath("fr", "/admin/users/c1", locales)).toBe("/fr/admin/users/c1");
    expect(localizedPath("en", "/", locales)).toBe("/en");
    expect(localizedPath("en", "/pilates?x=1#top")).toBe("/en/pilates?x=1#top");
  });

  it("keeps a path that already has a language", () => {
    expect(localizedPath("ar", "/fr/pilates", locales)).toBe("/fr/pilates");
    expect(localizedPath("fr", "/zh-CN?x=1", locales)).toBe("/zh-CN?x=1");
  });

  it("never leads off the site", () => {
    expect(localizedPath("fr", "//evil.example/x", locales)).toBe("/fr");
    expect(localizedPath("fr", "https://evil.example", locales)).toBe("/fr");
  });
});
