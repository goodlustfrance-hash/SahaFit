import { describe, expect, it } from "vitest";

import { GUEST_EXERCISE_LIMIT, isMembersOnlyPath, membersSignUpHref, splitLocalePath } from "./access";

describe("members-only access", () => {
  it("reads the locale and the section of a path, with or without the locale", () => {
    expect(splitLocalePath("/fr/hiit/videos")).toEqual({ locale: "fr", section: "hiit" });
    expect(splitLocalePath("/zh-CN/running")).toEqual({ locale: "zh-CN", section: "running" });
    expect(splitLocalePath("/hiit")).toEqual({ locale: null, section: "hiit" });
    expect(splitLocalePath("/fr")).toEqual({ locale: "fr", section: null });
    expect(splitLocalePath("/")).toEqual({ locale: null, section: null });
  });

  it("reserves the training sections, not the home page, the custom workout, sign-up or legal pages", () => {
    for (const path of ["/fr/hiit", "/en/hiit/videos", "/running/history", "/ar/combat", "/fr/programs/abc", "/fr/tools/fridge", "/statistics", "/fr/leaderboard", "/fr/profile"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: true });
    }
    for (const path of ["/", "/fr", "/fr/workout", "/workout", "/fr/auth/signup", "/fr/auth/signin", "/fr/legal/terms", "/fr/about", "/fr/share", "/fr/hiit-like-page"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: false });
    }
  });

  it("sends to sign-up with the way back", () => {
    expect(membersSignUpHref("fr", "/fr/hiit?x=1")).toBe("/fr/auth/signup?redirect=%2Ffr%2Fhiit%3Fx%3D1&from=members");
    expect(GUEST_EXERCISE_LIMIT).toBe(3);
  });
});
