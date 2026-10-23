import { describe, expect, it } from "vitest";

import {
  APP_RETURN_URL,
  handoffChallenge,
  isHandoffToken,
  keptOnboardingCallback,
  onboardingCallback,
  parseAppReturn,
  randomHandoffToken,
  requestedNextPath,
  safeNextPath,
} from "./app-google-handoff";

describe("Google sign-in handoff of the store app", () => {
  it("makes unguessable base64url tokens and a matching challenge", async () => {
    const a = randomHandoffToken();
    const b = randomHandoffToken();
    expect(isHandoffToken(a)).toBe(true);
    expect(a).not.toBe(b);
    const challenge = await handoffChallenge(a);
    expect(isHandoffToken(challenge)).toBe(true);
    expect(await handoffChallenge(a)).toBe(challenge);
    expect(await handoffChallenge(b)).not.toBe(challenge);
  });

  it("matches the RFC 7636 example (PKCE S256)", async () => {
    expect(await handoffChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("only lets the app go to pages of the site", () => {
    expect(safeNextPath("/fr/profile?tab=1")).toBe("/fr/profile?tab=1");
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "",
      null,
      undefined,
      "fr/profile",
      "javascript:alert(1)",
      // Browsers drop tabs and line breaks and read "\\" as "/": these open evil.example
      "/\t/evil.example",
      "/\n/evil.example",
      "/\r/evil.example",
      "/fr\\..\\\\evil.example",
    ]) {
      expect(safeNextPath(bad)).toBe("/");
    }
  });

  it("reads the page to come back to after signing in, from the site only", () => {
    expect(requestedNextPath(new URLSearchParams({ redirect: "/fr/programs/x" }))).toBe("/fr/programs/x");
    expect(requestedNextPath(new URLSearchParams({ callbackUrl: "/fr/tools/chef-ia" }))).toBe("/fr/tools/chef-ia");
    expect(requestedNextPath(new URLSearchParams({ redirect: "javascript:fetch('/x')" }))).toBeNull();
    expect(requestedNextPath(new URLSearchParams({ redirect: "https://evil.example" }))).toBeNull();
    expect(requestedNextPath(new URLSearchParams())).toBeNull();
  });

  it("keeps the sign-up page through the e-mail confirmation, and nothing else", () => {
    expect(onboardingCallback("/fr/programs/x")).toBe("/onboarding?next=%2Ffr%2Fprograms%2Fx");
    expect(onboardingCallback("/abonnement?tab=coach")).toBe("/onboarding?next=%2Fabonnement%3Ftab%3Dcoach");
    for (const none of [undefined, "/", "https://evil.example", "//evil.example"]) expect(onboardingCallback(none)).toBe("/onboarding");
    // better-auth gives the callback back decoded once
    expect(keptOnboardingCallback("/onboarding?next=/fr/programs/x")).toBe("/onboarding?next=%2Ffr%2Fprograms%2Fx");
    expect(keptOnboardingCallback("/onboarding?next=/abonnement?tab=coach")).toBe("/onboarding?next=%2Fabonnement%3Ftab%3Dcoach");
    for (const other of [null, "/", "https://evil.example/onboarding?next=/x", "/onboarding?next=//evil.example", "/onboarding?next=https://evil.example"]) {
      expect(keptOnboardingCallback(other)).toBe("/onboarding");
    }
  });

  it("keeps the sign-up page from the link of better-auth 1.6, which encodes the whole callback", () => {
    // signUpEmail's callbackURL "/onboarding?next=%2Ffr%2Fprograms%2Fx" is encoded once more in the link
    const link = (callbackURL: string) =>
      new URL(`https://saha-fit.com/api/auth/verify-email?token=T&callbackURL=${encodeURIComponent(callbackURL)}`).searchParams.get("callbackURL");
    for (const page of ["/fr/programs/x", "/abonnement?tab=coach"]) {
      const callback = onboardingCallback(page);
      expect(keptOnboardingCallback(link(callback))).toBe(callback);
    }
    expect(keptOnboardingCallback(link("/onboarding"))).toBe("/onboarding");
    // Still only a page of the site, and an encoding that cannot be read keeps the profile alone
    for (const other of ["/onboarding?next=%2F%2Fevil.example", "/onboarding?next=https%3A%2F%2Fevil.example", "/onboarding?next=%E0%A4%A"]) {
      expect(keptOnboardingCallback(other)).toBe("/onboarding");
    }
  });

  it("reads the address the app was opened with", () => {
    const token = randomHandoffToken();
    expect(parseAppReturn(`${APP_RETURN_URL}?token=${token}`)).toEqual({ token });
    expect(parseAppReturn(`${APP_RETURN_URL}/?token=${token}`)).toEqual({ token });
    expect(parseAppReturn(`${APP_RETURN_URL}?error=access_denied`)).toEqual({ error: "access_denied" });
    expect(parseAppReturn(`${APP_RETURN_URL}?token=short`)).toEqual({ error: "unknown" });
    expect(parseAppReturn("https://saha-fit.com/fr")).toBeNull();
  });

  it("leaves the way back from a payment, and other paths, to their own pages", () => {
    expect(parseAppReturn(`${APP_RETURN_URL}/billing?kind=checkout&status=success&session_id=cs_test_1`)).toBeNull();
    expect(parseAppReturn(`${APP_RETURN_URL}/billing`)).toBeNull();
    expect(parseAppReturn(`${APP_RETURN_URL}/billing/?kind=portal`)).toBeNull();
    expect(parseAppReturn(`${APP_RETURN_URL}x?token=${randomHandoffToken()}`)).toBeNull();
    expect(parseAppReturn(APP_RETURN_URL)).toEqual({ error: "unknown" });
    expect(parseAppReturn(`${APP_RETURN_URL}/`)).toEqual({ error: "unknown" });
  });
});
