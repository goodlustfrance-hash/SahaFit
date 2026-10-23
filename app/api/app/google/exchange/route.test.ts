import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ consumeHandoff: vi.fn() }));

vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/auth/server/app-google-handoff.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/auth/server/app-google-handoff.server")>()),
  consumeHandoff: mocks.consumeHandoff,
}));

import { GET } from "./route";

import { isSessionCookie } from "@/features/auth/server/app-google-handoff.server";

const exchange = (cookie = "") =>
  GET(new NextRequest("https://saha-fit.com/api/app/google/exchange?token=t&verifier=v&next=/fr/profile", { headers: cookie ? { cookie } : {} }));

const expiresAt = new Date(Date.now() + 86_400_000);

describe("the app's side of the Google sign-in handoff", () => {
  beforeEach(() => mocks.consumeHandoff.mockReset());

  it("knows better-auth's session cookies, the cache cut into pieces included", () => {
    for (const name of [
      "better-auth.session_token",
      "__Secure-better-auth.session_token",
      "better-auth.session_data",
      "__Secure-better-auth.session_data.0",
      "better-auth.session_data.12",
    ]) {
      expect({ name, session: isSessionCookie(name) }).toEqual({ name, session: true });
    }
    for (const name of ["better-auth.dont_remember", "better-auth.session_token.0", "x-better-auth.session_datax", "Next-Locale"]) {
      expect({ name, session: isSessionCookie(name) }).toEqual({ name, session: false });
    }
  });

  it("sets every cookie of the new session in the app, and removes an older cache they do not replace", async () => {
    mocks.consumeHandoff.mockResolvedValue({
      cookies: [
        { name: "__Secure-better-auth.session_token", value: "tok.sig" },
        { name: "__Secure-better-auth.session_data.0", value: "part0" },
        { name: "__Secure-better-auth.session_data.1", value: "part1" },
      ],
      sessionExpiresAt: expiresAt,
    });
    const response = await exchange("__Secure-better-auth.session_data=old; Next-Locale=fr");
    expect(response.headers.get("location")).toBe("https://saha-fit.com/fr/profile");
    const set = Object.fromEntries(response.cookies.getAll().map((cookie) => [cookie.name, cookie]));
    expect(set["__Secure-better-auth.session_token"]).toMatchObject({ value: "tok.sig", secure: true, httpOnly: true, path: "/" });
    expect(set["__Secure-better-auth.session_data.0"]).toMatchObject({ value: "part0" });
    expect(set["__Secure-better-auth.session_data.1"]).toMatchObject({ value: "part1" });
    expect(set["__Secure-better-auth.session_data"]).toMatchObject({ value: "", maxAge: 0, secure: true, path: "/" });
    expect(set["Next-Locale"]).toBeUndefined();
  });

  it("goes back to the sign-in page with a used, expired or forged token", async () => {
    mocks.consumeHandoff.mockResolvedValue(null);
    const response = await exchange();
    expect(response.headers.get("location")).toBe("https://saha-fit.com/auth/signin?error=google_app");
    expect(response.cookies.getAll()).toEqual([]);
  });
});
