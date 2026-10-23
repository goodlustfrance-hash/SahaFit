import { describe, expect, it } from "vitest";

import { GUEST_EXERCISE_LIMIT, isLinkPreviewOfProgram, isMembersOnlyPath, membersSignUpHref, splitLocalePath } from "./access";

describe("members-only access", () => {
  it("reads the locale and the section of a path, with or without the locale", () => {
    expect(splitLocalePath("/fr/hiit/videos")).toEqual({ locale: "fr", section: "hiit", page: "videos" });
    expect(splitLocalePath("/zh-CN/running")).toEqual({ locale: "zh-CN", section: "running", page: null });
    expect(splitLocalePath("/tools/chef-ia")).toEqual({ locale: null, section: "tools", page: "chef-ia" });
    expect(splitLocalePath("/fr")).toEqual({ locale: "fr", section: null, page: null });
    expect(splitLocalePath("/")).toEqual({ locale: null, section: null, page: null });
  });

  it("reserves the training sections, not the home page, the custom workout, sign-up or legal pages", () => {
    for (const path of ["/en/hiit/videos", "/hiit/videos", "/running", "/running/history", "/fr/programs", "/fr/programs/abc", "/fr/programs/generate", "/fr/tools/chef-ia", "/tools/chef-ia", "/statistics", "/fr/leaderboard", "/fr/profile", "/fr/ai-coach", "/coach/alerts"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: true });
    }
    for (const path of ["/", "/fr", "/fr/seance", "/seance", "/fr/auth/signup", "/fr/auth/signin", "/fr/legal/terms", "/fr/about", "/fr/share", "/fr/hiit-like-page", "/fr/pilates-studio", "/fr/decouvrir", "/decouvrir"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: false });
    }
  });

  it("treats Next's segment prefetches and RSC payloads as the page they belong to", () => {
    for (const path of ["/fr/profile.segments/_tree.segment.rsc", "/fr/profile.segments/_tree.segment", "/fr/profile.rsc", "/fr/hiit/videos.segments/_tree.segment.rsc", "/programs.segments/_tree.segment.rsc"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: true });
    }
    for (const path of ["/fr/tools.segments/_tree.segment.rsc", "/fr/hiit.rsc", "/fr/decouvrir.segments/_tree.segment.rsc"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: false });
    }
  });

  it("opens what needs no account: the HIIT timer, the Pilates and combat pages, the guided bag rounds", () => {
    for (const path of ["/fr/hiit", "/hiit", "/en/hiit/", "/ar/combat", "/combat", "/fr/pilates", "/pilates", "/es/pilates", "/fr/tools/bag-rounds", "/tools/bag-rounds"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: false });
    }
    // Only their own page: what is under them stays for members
    for (const path of ["/fr/hiit/videos", "/fr/pilates/history", "/fr/combat/stats"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: true });
    }
  });

  it("keeps the tools page and its calculators open to everyone", () => {
    for (const path of ["/fr/tools", "/tools", "/fr/tools/bmi-calculator", "/en/tools/calorie-calculator/oxford-calculator", "/tools/heart-rate-zones", "/ar/tools/calorie-calculator", "/fr/tools/one-rep-max"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: false });
    }
  });

  it("lets the link previews of messaging apps read a shared program, not search engines nor other pages", () => {
    const whatsapp = "WhatsApp/2.23.20.0 A";
    expect(isLinkPreviewOfProgram("/fr/programs/force-8-semaines-ab12", whatsapp)).toBe(true);
    expect(isLinkPreviewOfProgram("/fr/programs/force-8-semaines-ab12", "facebookexternalhit/1.1")).toBe(true);
    expect(isLinkPreviewOfProgram("/fr/programs", whatsapp)).toBe(false);
    expect(isLinkPreviewOfProgram("/fr/hiit", whatsapp)).toBe(false);
    expect(isLinkPreviewOfProgram("/fr/programs/abc", "Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(false);
    expect(isLinkPreviewOfProgram("/fr/programs/abc", null)).toBe(false);
  });

  it("sends to sign-up with the way back", () => {
    expect(membersSignUpHref("fr", "/fr/hiit?x=1")).toBe("/fr/auth/signup?redirect=%2Ffr%2Fhiit%3Fx%3D1&from=members");
    expect(GUEST_EXERCISE_LIMIT).toBe(3);
  });
});
