import { describe, expect, it } from "vitest";

import { isSplashFreePath } from "./SplashScreen";

describe("isSplashFreePath", () => {
  it("skips the splash on the running and HIIT pages, with or without a locale prefix", () => {
    for (const path of ["/running", "/fr/running", "/running/history", "/hiit", "/fr/hiit", "/zh-CN/hiit", "/en/hiit/"]) {
      expect(isSplashFreePath(path)).toBe(true);
    }
  });

  it("keeps the splash everywhere else", () => {
    for (const path of ["/", "/fr", "/fr/profile", "/fr/hiitness", "/fr/tools/hiit", "/fr/programs/hiit-plan"]) {
      expect(isSplashFreePath(path)).toBe(false);
    }
    expect(isSplashFreePath(null)).toBe(false);
  });
});
