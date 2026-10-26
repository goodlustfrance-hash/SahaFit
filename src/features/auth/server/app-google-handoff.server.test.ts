import { describe, expect, it, vi } from "vitest";

vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));

import { handoffChallenge, randomHandoffToken } from "../lib/app-google-handoff";
import {
  FRESH_SESSION_MS,
  START_COOKIE_MAX_AGE_S,
  clearedStartCookie,
  isFreshSession,
  startCookie,
  startedInThisBrowser,
} from "./app-google-handoff.server";

const NOW = Date.parse("2026-10-26T09:00:00Z");

describe("the tab's start cookie of the app's Google sign-in", () => {
  it("is the challenge and its time, for /api/app/google only, with the __Secure- prefix over HTTPS", async () => {
    const challenge = await handoffChallenge(randomHandoffToken());
    expect(startCookie(challenge, true, NOW)).toEqual({
      name: "__Secure-sahafit.app_google_start",
      value: `${challenge}.${NOW}`,
      options: { httpOnly: true, secure: true, sameSite: "lax", path: "/api/app/google", maxAge: 600 },
    });
    expect(startCookie(challenge, false, NOW)).toMatchObject({ name: "sahafit.app_google_start", options: { secure: false } });
    expect(clearedStartCookie(true)).toMatchObject({ name: "__Secure-sahafit.app_google_start", value: "", options: { path: "/api/app/google", maxAge: 0 } });
  });

  it("matches its own challenge only, within its 10 minutes", async () => {
    const challenge = await handoffChallenge(randomHandoffToken());
    const other = await handoffChallenge(randomHandoffToken());
    const { value } = startCookie(challenge, true, NOW);
    expect(startedInThisBrowser(value, challenge, NOW + 1000)).toBe(true);
    expect(startedInThisBrowser(value, challenge, NOW + START_COOKIE_MAX_AGE_S * 1000)).toBe(true);
    expect(startedInThisBrowser(value, challenge, NOW + START_COOKIE_MAX_AGE_S * 1000 + 1)).toBe(false);
    expect(startedInThisBrowser(value, other, NOW)).toBe(false);
    for (const bad of [undefined, "", challenge, `${challenge}.`, `${challenge}.soon`, `${challenge}.1.5`, `.${NOW}`, `${challenge.slice(1)}.${NOW}`, `${challenge}x.${NOW}`]) {
      expect({ bad, match: startedInThisBrowser(bad, challenge, NOW) }).toEqual({ bad, match: false });
    }
    expect(startedInThisBrowser(value, "not-a-challenge", NOW)).toBe(false);
  });
});

describe("the session done hands over", () => {
  it("is the one the callback has just made", () => {
    expect(isFreshSession(new Date(NOW - 5000), NOW)).toBe(true);
    expect(isFreshSession(new Date(NOW - 5000).toISOString(), NOW)).toBe(true);
    expect(isFreshSession(new Date(NOW - FRESH_SESSION_MS - 1), NOW)).toBe(false);
    for (const bad of [null, undefined, "", "yesterday"]) expect(isFreshSession(bad, NOW)).toBe(false);
  });
});
