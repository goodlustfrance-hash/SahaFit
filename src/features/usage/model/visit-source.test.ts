import { describe, expect, it } from "vitest";

import { isSignUpPath, linkSource, signUpHrefWithSource, visitSource } from "./visit-source";

const ORIGIN = "https://saha-fit.com";

describe("linkSource", () => {
  it("reads ?ref= first, then ?utm_source=", () => {
    expect(linkSource("?ref=insta&utm_source=newsletter")).toBe("insta");
    expect(linkSource("?utm_source=Newsletter")).toBe("newsletter");
    expect(linkSource("?ref=&utm_source=tiktok")).toBe("tiktok");
  });

  it("is null without a source, and 'other' for a value that cannot be one", () => {
    expect(linkSource("")).toBeNull();
    expect(linkSource("?from=members")).toBeNull();
    expect(linkSource("?ref=Mon%20lien%20perso")).toBe("other");
  });
});

describe("visitSource", () => {
  const visit = (search: string, referrer: string) => visitSource({ search, referrer, host: "saha-fit.com" });

  it("prefers the link's source over the site that led here", () => {
    expect(visit("?ref=coach_marie", "https://www.google.com/")).toBe("coach_marie");
    expect(visit("?utm_source=instagram", "")).toBe("instagram");
  });

  it("names the other site by its host, without www", () => {
    expect(visit("", "https://www.google.com/search?q=sahafit")).toBe("google.com");
    expect(visit("", "https://l.instagram.com/")).toBe("l.instagram.com");
    expect(visit("", "android-app://com.google.android.gm/")).toBe("com.google.android.gm");
  });

  it("is direct without a referrer, from SahaFit itself, or with an unreadable one", () => {
    expect(visit("", "")).toBe("direct");
    expect(visit("", "https://saha-fit.com/fr/seance")).toBe("direct");
    expect(visit("", "https://www.saha-fit.com/fr")).toBe("direct");
    expect(visit("", "not a url")).toBe("direct");
  });
});

describe("sign-up links", () => {
  it("recognises the sign-up page with or without the language", () => {
    expect(isSignUpPath("/fr/auth/signup")).toBe(true);
    expect(isSignUpPath("/zh-CN/auth/signup")).toBe(true);
    expect(isSignUpPath("/auth/signup")).toBe(true);
    expect(isSignUpPath("/fr/auth/signin")).toBe(false);
    expect(isSignUpPath("/fr/seance")).toBe(false);
  });

  it("adds the source to a sign-up link and keeps its other parameters", () => {
    expect(signUpHrefWithSource("/fr/auth/signup", "insta", ORIGIN)).toBe("/fr/auth/signup?ref=insta");
    expect(signUpHrefWithSource("/fr/auth/signup?redirect=%2Ffr%2Fseance", "insta", ORIGIN)).toBe(
      "/fr/auth/signup?redirect=%2Ffr%2Fseance&ref=insta",
    );
    expect(signUpHrefWithSource(`${ORIGIN}/en/auth/signup?ref=old`, "insta", ORIGIN)).toBe("/en/auth/signup?ref=insta");
  });

  it("leaves the other links and a visit without source alone", () => {
    expect(signUpHrefWithSource("/fr/auth/signup", null, ORIGIN)).toBeNull();
    expect(signUpHrefWithSource("/fr/seance", "insta", ORIGIN)).toBeNull();
    expect(signUpHrefWithSource("https://evil.example/fr/auth/signup", "insta", ORIGIN)).toBeNull();
  });
});
