import { describe, expect, it } from "vitest";

import { APP_RETURN_URL, handoffChallenge, isHandoffToken, parseAppReturn, randomHandoffToken, safeNextPath } from "./app-google-handoff";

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
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "", null, undefined, "fr/profile"]) {
      expect(safeNextPath(bad)).toBe("/");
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
});
