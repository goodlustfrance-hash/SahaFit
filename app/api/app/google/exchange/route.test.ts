import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ consumeHandoff: vi.fn() }));

vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/auth/lib/better-auth", () => ({ TRUSTED_ORIGINS: ["https://saha-fit.com", "https://www.saha-fit.com", "sahafit://"] }));
vi.mock("@/features/auth/server/app-google-handoff.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/auth/server/app-google-handoff.server")>()),
  consumeHandoff: mocks.consumeHandoff,
}));

import { GET, POST } from "./route";

import { isSessionCookie } from "@/features/auth/server/app-google-handoff.server";
import { randomHandoffToken } from "@/features/auth/lib/app-google-handoff";

const SITE = "https://saha-fit.com";
const TOKEN = randomHandoffToken();
const VERIFIER = randomHandoffToken();
const JSON_BODY = JSON.stringify({ token: TOKEN, verifier: VERIFIER });

interface PostOptions {
  /** null: no Origin header at all */
  origin?: string | null;
  fetchSite?: string;
  contentType?: string;
  body?: string;
  cookie?: string;
}

/** What the app's page sends (fetch, same origin, JSON), or what another site could make a browser send. */
const exchange = ({ origin = SITE, fetchSite, contentType = "application/json", body = JSON_BODY, cookie }: PostOptions = {}) =>
  POST(
    new NextRequest(`${SITE}/api/app/google/exchange`, {
      method: "POST",
      headers: {
        ...(origin === null ? {} : { origin }),
        ...(fetchSite ? { "sec-fetch-site": fetchSite } : {}),
        ...(contentType ? { "content-type": contentType } : {}),
        ...(cookie ? { cookie } : {}),
      },
      body,
    }),
  );

const expiresAt = new Date(Date.now() + 86_400_000);
const handoff = {
  cookies: [
    { name: "__Secure-better-auth.session_token", value: "tok.sig" },
    { name: "__Secure-better-auth.session_data.0", value: "part0" },
    { name: "__Secure-better-auth.session_data.1", value: "part1" },
  ],
  sessionExpiresAt: expiresAt,
};

describe("the app's side of the Google sign-in handoff", () => {
  beforeEach(() => {
    mocks.consumeHandoff.mockReset();
    mocks.consumeHandoff.mockResolvedValue(handoff);
  });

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

  it("sets every cookie of the new session for the app's page, and removes an older cache they do not replace", async () => {
    const response = await exchange({ fetchSite: "same-origin", cookie: "__Secure-better-auth.session_data=old; Next-Locale=fr" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("location")).toBeNull();
    expect(mocks.consumeHandoff).toHaveBeenCalledExactlyOnceWith(TOKEN, VERIFIER);
    const set = Object.fromEntries(response.cookies.getAll().map((cookie) => [cookie.name, cookie]));
    expect(set["__Secure-better-auth.session_token"]).toMatchObject({ value: "tok.sig", secure: true, httpOnly: true, sameSite: "lax", path: "/" });
    expect(set["__Secure-better-auth.session_data.0"]).toMatchObject({ value: "part0" });
    expect(set["__Secure-better-auth.session_data.1"]).toMatchObject({ value: "part1" });
    expect(set["__Secure-better-auth.session_data"]).toMatchObject({ value: "", maxAge: 0, secure: true, path: "/" });
    expect(set["Next-Locale"]).toBeUndefined();
  });

  it("takes a page of the site's other origins, and a browser that does not send Sec-Fetch-Site", async () => {
    for (const origin of [SITE, "https://www.saha-fit.com"]) {
      const response = await exchange({ origin });
      expect({ origin, status: response.status }).toEqual({ origin, status: 200 });
    }
  });

  it("sets nothing with a used, expired or forged token", async () => {
    mocks.consumeHandoff.mockResolvedValue(null);
    const response = await exchange();
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "INVALID_HANDOFF" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.cookies.getAll()).toEqual([]);
  });

  it("refuses a body without the two tokens before reading the handoff", async () => {
    for (const body of ["{}", "null", "[]", `{"token":"${TOKEN}"}`, `{"token":"${TOKEN}","verifier":"short"}`, "not json", "x".repeat(2000)]) {
      const response = await exchange({ body });
      const sent = body.slice(0, 40);
      expect({ sent, status: response.status }).toEqual({ sent, status: body.length > 1024 ? 413 : 400 });
      expect(response.cookies.getAll()).toEqual([]);
    }
    expect(mocks.consumeHandoff).not.toHaveBeenCalled();
  });
});

describe("login CSRF: another site cannot sign a browser in to someone else's account", () => {
  beforeEach(() => {
    mocks.consumeHandoff.mockReset();
    mocks.consumeHandoff.mockResolvedValue(handoff);
  });

  it("sets no cookie for a link: GET, as old pages and links sent it, goes to the sign-in page", async () => {
    const params = new URLSearchParams({ token: TOKEN, verifier: VERIFIER, next: "/fr/profile" });
    const response = GET(new NextRequest(`${SITE}/api/app/google/exchange?${params}`, { headers: { "sec-fetch-site": "cross-site" } }));
    expect(response.headers.get("location")).toBe(`${SITE}/auth/signin?error=google_app`);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(mocks.consumeHandoff).not.toHaveBeenCalled();
  });

  it("refuses a POST from another site, without Origin, or with an Origin that only looks like the site's", async () => {
    for (const origin of [
      "https://evil.example",
      "null",
      null,
      "",
      "https://saha-fit.com.evil.example",
      "https://saha-fit.com@evil.example",
      "https://saha-fit.com/",
      "https://saha-fit.com:443/path",
      "http://saha-fit.com",
      "sahafit://",
    ]) {
      const response = await exchange({ origin });
      expect({ origin, status: response.status }).toEqual({ origin, status: 403 });
      expect(response.cookies.getAll()).toEqual([]);
    }
    expect(mocks.consumeHandoff).not.toHaveBeenCalled();
  });

  it("refuses a request the browser says comes from elsewhere, even with a trusted Origin", async () => {
    for (const fetchSite of ["cross-site", "same-site", "none"]) {
      const response = await exchange({ fetchSite });
      expect({ fetchSite, status: response.status }).toEqual({ fetchSite, status: 403 });
      expect(response.cookies.getAll()).toEqual([]);
    }
    expect(mocks.consumeHandoff).not.toHaveBeenCalled();
  });

  it("refuses what an HTML form can send without asking (urlencoded, multipart, text/plain with JSON inside)", async () => {
    const forms: PostOptions[] = [
      { contentType: "application/x-www-form-urlencoded", body: new URLSearchParams({ token: TOKEN, verifier: VERIFIER }).toString() },
      { contentType: "multipart/form-data; boundary=x", body: `--x\r\nContent-Disposition: form-data; name="token"\r\n\r\n${TOKEN}\r\n--x--\r\n` },
      // <form enctype="text/plain"> with an input named {"token":"…","verifier":"…","x":" and the value "}
      { contentType: "text/plain", body: JSON_BODY },
      { contentType: "text/plain;charset=UTF-8", body: JSON_BODY },
      { contentType: "", body: JSON_BODY },
    ];
    for (const form of forms) {
      // From another site: its Origin is refused first
      const crossSite = await exchange({ ...form, origin: "https://evil.example", fetchSite: "cross-site" });
      expect({ type: form.contentType, status: crossSite.status }).toEqual({ type: form.contentType, status: 403 });
      expect(crossSite.cookies.getAll()).toEqual([]);
      // And even with the site's Origin (an old browser, a page of the site): JSON only
      const sameOrigin = await exchange(form);
      expect({ type: form.contentType, status: sameOrigin.status }).toEqual({ type: form.contentType, status: 415 });
      expect(sameOrigin.cookies.getAll()).toEqual([]);
    }
    expect(mocks.consumeHandoff).not.toHaveBeenCalled();
  });
});
