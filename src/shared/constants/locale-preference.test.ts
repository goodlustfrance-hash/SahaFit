import { describe, expect, it } from "vitest";

import { DEFAULT_LOCALE, preferredLocale } from "./locale-preference";

describe("preferredLocale", () => {
  it("is French when the visitor chose nothing", () => {
    expect(DEFAULT_LOCALE).toBe("fr");
    expect(preferredLocale(undefined)).toBe("fr");
    expect(preferredLocale(null)).toBe("fr");
    expect(preferredLocale("")).toBe("fr");
  });

  it("keeps a language picked in the selector", () => {
    expect(preferredLocale("en")).toBe("en");
    expect(preferredLocale("zh-CN")).toBe("zh-CN");
    expect(preferredLocale("ar")).toBe("ar");
  });

  it("ignores a value that is not one of the app's languages", () => {
    expect(preferredLocale("de")).toBe("fr");
    expect(preferredLocale("zh-cn")).toBe("fr");
  });
});
