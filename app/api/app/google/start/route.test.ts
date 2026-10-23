import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * The store app's Google sign-in through the browser tab, on a real better-auth (memory database, a fake Google that
 * only answers its token endpoint): the tab has its own cookies, empty when it opens, and only what the site sets in
 * it comes back with Google's answer. better-auth 1.6 refuses a callback without the state cookie of its start.
 */

const t = vi.hoisted(() => ({
  site: "https://saha-fit.com",
  googleClientId: "test-client.apps.googleusercontent.com",
  db: { user: [], session: [], account: [], verification: [] } as Record<string, Record<string, unknown>[]>,
  idToken: "",
  handoffs: [] as { challenge: string; cookies: { name: string; value: string }[] }[],
}));

vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/auth/server/app-google-handoff.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/auth/server/app-google-handoff.server")>()),
  createHandoff: async (input: { challenge: string; cookies: { name: string; value: string }[] }) => {
    t.handoffs.push(input);
    return "h".repeat(43);
  },
}));
vi.mock("@/features/auth/lib/better-auth", async () => {
  const { betterAuth } = await import("better-auth");
  const { admin } = await import("better-auth/plugins");
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  const { USER_ADDITIONAL_FIELDS } = await import("@/features/auth/lib/user-fields");
  const { CLOSED_AUTH_PATHS } = await import("@/features/auth/lib/auth-paths");
  const auth = betterAuth({
    secret: "test-secret-for-the-app-google-sign-in-0123456789",
    baseURL: t.site,
    trustedOrigins: [t.site, "sahafit://"],
    disabledPaths: CLOSED_AUTH_PATHS,
    database: memoryAdapter(t.db),
    logger: { disabled: true },
    telemetry: { enabled: false },
    plugins: [admin()],
    user: { additionalFields: USER_ADDITIONAL_FIELDS },
    session: { cookieCache: { enabled: true, maxAge: 60 * 60 * 24 * 30 } },
    emailAndPassword: { enabled: true, requireEmailVerification: true },
    socialProviders: {
      google: {
        clientId: t.googleClientId,
        clientSecret: "test-not-a-secret",
        mapProfileToUser: (profile) => ({ firstName: profile.given_name, lastName: profile.family_name }),
      },
    },
  });
  return { auth, TRUSTED_ORIGINS: [t.site, "sahafit://"] };
});

import { GET as done } from "../done/route";
import { GET as authGET, POST as authPOST } from "../../../auth/[...all]/route";
import { GET as start } from "./route";

import { signInRefusalOf } from "@/features/auth/lib/sign-in-error";
import { auth } from "@/features/auth/lib/better-auth";
import { handoffChallenge, isRelativeAuthCallback, parseAppReturn, randomHandoffToken } from "@/features/auth/lib/app-google-handoff";

/** A browser's cookies for the site (one host, path /): what Set-Cookie gives, sent back with every request. */
class CookieJar {
  private readonly cookies = new Map<string, string>();

  take(response: Response): void {
    for (const line of response.headers.getSetCookie()) {
      const [pair, ...attributes] = line.split(";");
      const name = pair.slice(0, pair.indexOf("=")).trim();
      const value = pair.slice(pair.indexOf("=") + 1).trim();
      if (!value || attributes.some((attribute) => /^\s*max-age=0\s*$/i.test(attribute))) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  get header(): string {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
  }

  names(): string[] {
    return [...this.cookies.keys()];
  }
}

let connection = 0;
const get = (path: string, jar: CookieJar, address = `198.51.100.${(connection = (connection % 250) + 1)}`) =>
  new NextRequest(new URL(path, t.site), {
    headers: { ...(jar.header ? { cookie: jar.header } : {}), "x-real-ip": address, "accept-language": "fr-FR,fr;q=0.9" },
  });

const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
/** Google's ID token as the fake token endpoint gives it (the code flow reads it without checking a signature). */
const googleIdToken = (sub: string, email: string) =>
  `${b64({ alg: "RS256", kid: "test" })}.${b64({
    iss: "https://accounts.google.com",
    aud: t.googleClientId,
    sub,
    email,
    email_verified: true,
    name: "Gina User",
    given_name: "Gina",
    family_name: "User",
    iat: 1,
    exp: 4102444800,
  })}.test-signature`;

type GoogleAnswer = { sub: string; email: string } | "access_denied";

/** Google, after its sign-in page: back to the callback address better-auth gave it, with the state it gave. */
function googleAnswer(authorize: URL, answer: GoogleAnswer): string {
  const callback = new URL(authorize.searchParams.get("redirect_uri") ?? "");
  callback.searchParams.set("state", authorize.searchParams.get("state") ?? "");
  if (answer === "access_denied") {
    callback.searchParams.set("error", "access_denied");
  } else {
    t.idToken = googleIdToken(answer.sub, answer.email);
    callback.searchParams.set("code", "test-code");
  }
  return callback.toString();
}

/** The address the page of /api/app/google/done opens: the app, with a token or an error. */
async function appAddressOf(response: Response): Promise<string> {
  const page = await response.text();
  return JSON.parse(/location\.replace\((.*)\);/.exec(page)?.[1] ?? "null") as string;
}

/** The whole sign-in in a new tab: start, Google, callback, done; each step with the tab's cookies only. */
async function tabSignIn(challenge: string, answer: GoogleAnswer) {
  const tab = new CookieJar();
  const started = await start(get(`/api/app/google/start?challenge=${challenge}`, tab));
  tab.take(started);
  const authorize = new URL(started.headers.get("location") ?? "");
  const callback = await authGET(get(googleAnswer(authorize, answer), tab));
  tab.take(callback);
  const location = callback.headers.get("location") ?? "";
  const app = await appAddressOf(await done(get(location, tab)));
  return { started, authorize, callback, location, app, tab };
}

const newChallenge = async () => handoffChallenge(randomHandoffToken());

function seedUnconfirmedAccount(email: string) {
  const now = new Date();
  t.db.user.push({ id: "u-unconfirmed", email, name: "Lina", firstName: "Lina", lastName: "B", emailVerified: false, role: "user", createdAt: now, updatedAt: now });
  t.db.account.push({ id: "a-unconfirmed", userId: "u-unconfirmed", accountId: "u-unconfirmed", providerId: "credential", password: "x", createdAt: now, updatedAt: now });
}

beforeEach(() => {
  for (const table of Object.values(t.db)) table.length = 0;
  t.handoffs.length = 0;
  t.idToken = "";
  // No network: only Google's token endpoint answers, with the ID token of the test
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url !== "https://oauth2.googleapis.com/token") throw new Error(`no network in tests (${url})`);
      return Response.json({ access_token: "test-access", id_token: t.idToken, expires_in: 3600, token_type: "Bearer", scope: "openid email profile" });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the app's Google sign-in in the browser tab", () => {
  it("signs in with only the cookies the tab got from /api/app/google/start, and opens the app with a token", async () => {
    const challenge = await newChallenge();
    const flow = await tabSignIn(challenge, { sub: "g-1", email: "gina@test.fr" });

    expect(flow.started.status).toBe(302);
    expect(flow.started.headers.get("cache-control")).toBe("no-store");
    expect(flow.authorize.origin + flow.authorize.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(flow.authorize.searchParams.get("client_id")).toBe(t.googleClientId);
    expect(flow.authorize.searchParams.get("redirect_uri")).toBe(`${t.site}/api/auth/callback/google`);

    expect(flow.callback.status).toBe(302);
    expect(flow.location).toBe(`/api/app/google/done?challenge=${challenge}`);
    expect(flow.tab.names()).toContain("__Secure-better-auth.session_token");
    // The state cookie was used up by the callback
    expect(flow.tab.names()).not.toContain("__Secure-better-auth.state");

    expect(parseAppReturn(flow.app)).toEqual({ token: "h".repeat(43) });
    expect(t.handoffs).toHaveLength(1);
    expect(t.handoffs[0].challenge).toBe(challenge);
    expect(t.handoffs[0].cookies.map((cookie) => cookie.name)).toContain("__Secure-better-auth.session_token");
  });

  it("would fail without it: a sign-in started in the app's WebView comes back to a tab without its state cookie", async () => {
    // What the app did before: better-auth was asked from the WebView, then only Google's address went to the tab
    const webView = new CookieJar();
    const challenge = await newChallenge();
    const startedInWebView = await authPOST(
      new NextRequest(`${t.site}/api/auth/sign-in/social`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: t.site, "x-real-ip": "198.51.100.251" },
        body: JSON.stringify({ provider: "google", callbackURL: `/api/app/google/done?challenge=${challenge}`, errorCallbackURL: "/api/app/google/done", disableRedirect: true }),
      }),
    );
    webView.take(startedInWebView);
    expect(webView.names()).toContain("__Secure-better-auth.state");

    const tab = new CookieJar();
    const { url } = (await startedInWebView.json()) as { url: string };
    const callback = await authGET(get(googleAnswer(new URL(url), { sub: "g-1", email: "gina@test.fr" }), tab));
    expect(callback.headers.get("location")).toBe("/api/app/google/done?error=state_mismatch");
  });

  it("still sends an address to confirm first to the sign-in page's explanation (account_not_linked)", async () => {
    seedUnconfirmedAccount("lina@test.fr");
    const flow = await tabSignIn(await newChallenge(), { sub: "g-2", email: "lina@test.fr" });
    expect(flow.location).toBe("/api/app/google/done?error=account_not_linked");
    const result = parseAppReturn(flow.app);
    expect(result).toEqual({ error: "account_not_linked" });
    expect(signInRefusalOf((result as { error: string }).error)).toBe("account_not_linked");
    expect(t.handoffs).toHaveLength(0);
    expect(t.db.account.filter((account) => account.providerId === "google")).toHaveLength(0);
  });

  it("still sends a suspended account to the sign-in page's explanation (BANNED_USER)", async () => {
    await tabSignIn(await newChallenge(), { sub: "g-3", email: "sam@test.fr" });
    const user = t.db.user.find((row) => row.email === "sam@test.fr");
    expect(user).toBeDefined();
    Object.assign(user ?? {}, { banned: true });
    t.handoffs.length = 0;

    const flow = await tabSignIn(await newChallenge(), { sub: "g-3", email: "sam@test.fr" });
    expect(new URL(flow.location, t.site).searchParams.get("error")).toBe("BANNED_USER");
    const result = parseAppReturn(flow.app) as { error: string };
    expect(result.error).toBe("BANNED_USER");
    expect(signInRefusalOf(result.error)).toBe("banned");
    expect(t.handoffs).toHaveLength(0);
  });

  it("still ends a closed Google page as access_denied, which the app does not report", async () => {
    const flow = await tabSignIn(await newChallenge(), "access_denied");
    expect(flow.location).toBe("/api/app/google/done?error=access_denied");
    expect(parseAppReturn(flow.app)).toEqual({ error: "access_denied" });
    expect(t.handoffs).toHaveLength(0);
  });
});

describe("GET /api/app/google/start", () => {
  it("refuses an address without the app's challenge, and starts nothing", async () => {
    const challenge = await newChallenge();
    for (const query of ["", "?challenge=", "?challenge=short", `?challenge=${challenge}x`, `?challenge=${challenge.slice(1)}%2F`, "?challenge=../../evil"]) {
      const response = await start(get(`/api/app/google/start${query}`, new CookieJar()));
      expect({ query, status: response.status, location: response.headers.get("location") }).toEqual({ query, status: 400, location: null });
      expect(response.headers.getSetCookie()).toEqual([]);
    }
    expect(t.db.verification).toHaveLength(0);
  });

  it("takes nothing else from the address: always Google, always back to /api/app/google/done with the challenge", async () => {
    const challenge = await newChallenge();
    const evil = "https://evil.example/steal";
    const query = new URLSearchParams({ challenge, provider: "apple", callbackURL: evil, errorCallbackURL: evil, newUserCallbackURL: evil, redirect: evil });
    const response = await start(get(`/api/app/google/start?${query}`, new CookieJar()));
    expect(new URL(response.headers.get("location") ?? "").origin).toBe("https://accounts.google.com");
    expect(t.db.verification).toHaveLength(1);
    const stored = JSON.parse(String(t.db.verification[0].value)) as { callbackURL: string; errorURL: string; newUserURL?: string };
    expect(stored).toMatchObject({ callbackURL: `/api/app/google/done?challenge=${challenge}`, errorURL: "/api/app/google/done" });
    expect(stored.newUserURL).toBeUndefined();
    // The same callback the auth route itself would let through (isSafeCallback)
    expect(isRelativeAuthCallback(stored.callbackURL)).toBe(true);
  });

  it("never sends the tab anywhere but Google's sign-in page", async () => {
    const challenge = await newChallenge();
    const signInSocial = vi.spyOn(auth.api, "signInSocial");
    signInSocial.mockResolvedValueOnce({ headers: new Headers(), response: { url: "https://evil.example/o/oauth2/v2/auth", redirect: false } } as never);
    const elsewhere = await start(get(`/api/app/google/start?challenge=${challenge}`, new CookieJar()));
    expect(elsewhere.headers.get("location")).toBe(`${t.site}/api/app/google/done?error=google`);

    vi.spyOn(console, "error").mockImplementation(() => undefined);
    signInSocial.mockRejectedValueOnce(new Error("database down"));
    const failed = await start(get(`/api/app/google/start?challenge=${challenge}`, new CookieJar()));
    expect(failed.headers.get("location")).toBe(`${t.site}/api/app/google/done?error=google`);
    expect(failed.headers.getSetCookie()).toEqual([]);
  });

  it("starts a few sign-ins per connection, then opens the app again with an error", async () => {
    const statuses: (string | null)[] = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await start(get(`/api/app/google/start?challenge=${await newChallenge()}`, new CookieJar(), "203.0.113.9"));
      statuses.push(new URL(response.headers.get("location") ?? "").origin);
    }
    expect(statuses).toEqual(["https://accounts.google.com", "https://accounts.google.com", "https://accounts.google.com", t.site]);
    expect(t.db.verification).toHaveLength(3);
    const other = await start(get(`/api/app/google/start?challenge=${await newChallenge()}`, new CookieJar(), "203.0.113.10"));
    expect(new URL(other.headers.get("location") ?? "").origin).toBe("https://accounts.google.com");
  });
});
