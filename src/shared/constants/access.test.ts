import { describe, expect, it } from "vitest";

import { GUEST_EXERCISE_LIMIT, isMembersOnlyPath, membersSignUpHref, splitLocalePath } from "./access";

describe("members-only access", () => {
  it("reads the locale and the section of a path, with or without the locale", () => {
    expect(splitLocalePath("/fr/hiit/videos")).toEqual({ locale: "fr", section: "hiit", page: "videos" });
    expect(splitLocalePath("/zh-CN/running")).toEqual({ locale: "zh-CN", section: "running", page: null });
    expect(splitLocalePath("/tools/fridge")).toEqual({ locale: null, section: "tools", page: "fridge" });
    expect(splitLocalePath("/fr")).toEqual({ locale: "fr", section: null, page: null });
    expect(splitLocalePath("/")).toEqual({ locale: null, section: null, page: null });
  });

  it("reserves the training sections, not the home page, the custom workout, sign-up or legal pages", () => {
    for (const path of ["/fr/hiit", "/en/hiit/videos", "/running/history", "/ar/combat", "/fr/programs/abc", "/fr/tools/fridge", "/tools/fridge", "/fr/tools/bag-rounds", "/statistics", "/fr/leaderboard", "/fr/profile"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: true });
    }
    for (const path of ["/", "/fr", "/fr/workout", "/workout", "/fr/auth/signup", "/fr/auth/signin", "/fr/legal/terms", "/fr/about", "/fr/share", "/fr/hiit-like-page"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: false });
    }
  });

  it("keeps the tools page and its calculators open to everyone", () => {
    for (const path of ["/fr/tools", "/tools", "/fr/tools/bmi-calculator", "/en/tools/calorie-calculator/oxford-calculator", "/tools/heart-rate-zones", "/ar/tools/calorie-calculator"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: false });
    }
  });

  it("sends to sign-up with the way back", () => {
    expect(membersSignUpHref("fr", "/fr/hiit?x=1")).toBe("/fr/auth/signup?redirect=%2Ffr%2Fhiit%3Fx%3D1&from=members");
    expect(GUEST_EXERCISE_LIMIT).toBe(3);
  });
});
