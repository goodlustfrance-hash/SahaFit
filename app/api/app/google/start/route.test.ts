import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * The store app's Google sign-in through the browser tab, on a real better-auth (memory database, a fake Google that
 * only answers its token endpoint): the tab has its own cookies, empty when it opens, and only what the site sets in
 * it comes back with Google's answer. better-auth 1.6 refuses a callback without the state cookie of its start. The
 * app's WebView has cookies of its own too: it gets the session only by POSTing the token and its verifier.
 */

interface HandoffRow {
  id: string;
  identifier: string;
  value: string;
  expiresAt: Date;
}

const t = vi.hoisted(() => ({
  site: "https://saha-fit.com",
  googleClientId: "test-client.apps.googleusercontent.com",
  db: { user: [], session: [], account: [], verification: [] } as Record<string, Record<string, unknown>[]>,
  idToken: "",
  handoffs: [] as { challenge: string; cookies: { name: string; value: string }[] }[],
  /** The handoff rows of the real createHandoff and consumeHandoff (Prisma's verification table) */
  handoffRows: [] as HandoffRow[],
}));

vi.mock("@/shared/lib/prisma", () => ({
  prisma: {
    verification: {
      create: async ({ data }: { data: HandoffRow }) => {
        t.handoffRows.push(data);
        return data;
      },
      findFirst: async ({ where }: { where: { identifier: string } }) =>
        t.handoffRows.find((row) => row.identifier === where.identifier) ?? null,
      deleteMany: async ({ where }: { where: { id: string } }) => {
        const index = t.handoffRows.findIndex((row) => row.id === where.id);
        if (index >= 0) t.handoffRows.splice(index, 1);
        return { count: index >= 0 ? 1 : 0 };
      },
    },
  },
}));
vi.mock("@/features/auth/server/app-google-handoff.server", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/features/auth/server/app-google-handoff.server")>();
  return {
    ...original,
    createHandoff: async (input: Parameters<typeof original.createHandoff>[0]) => {
      t.handoffs.push(input);
      return original.createHandoff(input);
    },
  };
});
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

import { GET as exchangeGET, POST as exchangePOST } from "../exchange/route";
import { GET as done } from "../done/route";
import { GET as authGET, POST as authPOST } from "../../../auth/[...all]/route";
import { GET as start } from "./route";

import { FRESH_SESSION_MS, START_COOKIE_MAX_AGE_S } from "@/features/auth/server/app-google-handoff.server";
import { signInRefusalOf } from "@/features/auth/lib/sign-in-error";
import { auth } from "@/features/auth/lib/better-auth";
import { handoffChallenge, isHandoffToken, isRelativeAuthCallback, parseAppReturn, randomHandoffToken } from "@/features/auth/lib/app-google-handoff";

const START_COOKIE = "__Secure-sahafit.app_google_start";
const SESSION_COOKIE = "__Secure-better-auth.session_token";

interface JarCookie {
  name: string;
  value: string;
  path: string;
  expiresAt: number | null;
}

/** RFC 6265 5.1.4: a cookie of path /api/app/google goes to /api/app/google/done, not to / nor /api/app/googlex. */
const pathMatches = (requestPath: string, cookiePath: string) =>
  requestPath === cookiePath ||
  (requestPath.startsWith(cookiePath) && (cookiePath.endsWith("/") || requestPath.charAt(cookiePath.length) === "/"));

/**
 * A browser's cookies for the site (one host): what Set-Cookie gives, with its Path and its Max-Age (or Expires), sent
 * back with the requests it matches. `keepsExpired`: a browser that would still send a cookie after its Max-Age.
 */
class CookieJar {
  private readonly cookies = new Map<string, JarCookie>();

  constructor(private readonly keepsExpired = false) {}

  take(response: Response): void {
    for (const line of response.headers.getSetCookie()) {
      const [pair, ...attributes] = line.split(";").map((part) => part.trim());
      const name = pair.slice(0, pair.indexOf("="));
      const value = pair.slice(pair.indexOf("=") + 1);
      const attribute = (key: string) => attributes.find((part) => part.toLowerCase().startsWith(`${key}=`))?.slice(key.length + 1);
      const maxAge = attribute("max-age");
      const expires = attribute("expires");
      this.put(name, value, attribute("path") ?? "/", maxAge !== undefined ? Date.now() + Number(maxAge) * 1000 : expires ? Date.parse(expires) : null);
    }
  }

  put(name: string, value: string, path = "/", expiresAt: number | null = null): void {
    const key = `${path} ${name}`;
    if (!value || (expiresAt !== null && expiresAt <= Date.now())) this.cookies.delete(key);
    else this.cookies.set(key, { name, value, path, expiresAt });
  }

  private live(): JarCookie[] {
    return [...this.cookies.values()].filter((cookie) => this.keepsExpired || cookie.expiresAt === null || cookie.expiresAt > Date.now());
  }

  headerFor(requestPath: string): string {
    return this.live()
      .filter((cookie) => pathMatches(requestPath, cookie.path))
      .map(({ name, value }) => `${name}=${value}`)
      .join("; ");
  }

  names(): string[] {
    return this.live().map((cookie) => cookie.name);
  }

  value(name: string): string | undefined {
    return this.live().find((cookie) => cookie.name === name)?.value;
  }
}

let connection = 0;
const get = (path: string, jar: CookieJar, address = `198.51.100.${(connection = (connection % 250) + 1)}`) => {
  const url = new URL(path, t.site);
  const cookie = jar.headerFor(url.pathname);
  return new NextRequest(url, { headers: { ...(cookie ? { cookie } : {}), "x-real-ip": address, "accept-language": "fr-FR,fr;q=0.9" } });
};

/** The app's page in the WebView (finishAppGoogleSignIn): fetch POST, JSON, from the site's own origin. */
const webViewExchange = (webView: CookieJar, body: string, headers: Record<string, string> = { origin: t.site, "sec-fetch-site": "same-origin" }) => {
  const cookie = webView.headerFor("/api/app/google/exchange");
  return exchangePOST(
    new NextRequest(`${t.site}/api/app/google/exchange`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers },
      body,
    }),
  );
};

/** Who the site sees signed in with these cookies (null: nobody). */
const signedInAs = async (jar: CookieJar) => {
  const session = await auth.api.getSession({ headers: new Headers({ cookie: jar.headerFor("/fr/profile") }) });
  return session?.user?.email ?? null;
};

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

/** The whole sign-in in a tab (a new one, empty, unless given): start, Google, callback, done; with the tab's cookies only. */
async function tabSignIn(challenge: string, answer: GoogleAnswer, tab = new CookieJar()) {
  const started = await start(get(`/api/app/google/start?challenge=${challenge}`, tab));
  tab.take(started);
  const authorize = new URL(started.headers.get("location") ?? "");
  const callback = await authGET(get(googleAnswer(authorize, answer), tab));
  tab.take(callback);
  const location = callback.headers.get("location") ?? "";
  const finished = await done(get(location, tab));
  tab.take(finished);
  const app = await appAddressOf(finished);
  return { started, authorize, callback, location, finished, app, tab };
}

const newChallenge = async () => handoffChallenge(randomHandoffToken());

/** What the app keeps (the verifier) and what travels (its challenge). */
async function newVerifier() {
  const verifier = randomHandoffToken();
  return { verifier, challenge: await handoffChallenge(verifier) };
}

/** A browser signed in to the site (through a Google sign-in of its own, long done), with nothing else. */
async function signedInBrowser(sub: string, email: string) {
  const { tab } = await tabSignIn(await newChallenge(), { sub, email });
  t.handoffs.length = 0;
  t.handoffRows.length = 0;
  return tab;
}

/** The Date of the server and of the browsers moves on (only Date: better-auth's promises keep running). */
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

function seedUnconfirmedAccount(email: string) {
  const now = new Date();
  t.db.user.push({ id: "u-unconfirmed", email, name: "Lina", firstName: "Lina", lastName: "B", emailVerified: false, role: "user", createdAt: now, updatedAt: now });
  t.db.account.push({ id: "a-unconfirmed", userId: "u-unconfirmed", accountId: "u-unconfirmed", providerId: "credential", password: "x", createdAt: now, updatedAt: now });
}

beforeEach(() => {
  for (const table of Object.values(t.db)) table.length = 0;
  t.handoffs.length = 0;
  t.handoffRows.length = 0;
  t.idToken = "";
  // Only Date is faked (still at the real time when each test starts): time moves when a test says so (later)
  vi.useFakeTimers({ toFake: ["Date"] });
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
  vi.useRealTimers();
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

    const result = parseAppReturn(flow.app) as { token: string };
    expect(isHandoffToken(result.token)).toBe(true);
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

  it("marks the tab with the challenge (HttpOnly, Secure, SameSite=Lax, Path=/api/app/google, 10 minutes), next to better-auth's state", async () => {
    const challenge = await newChallenge();
    const response = await start(get(`/api/app/google/start?challenge=${challenge}`, new CookieJar()));
    const lines = response.headers.getSetCookie();
    const mark = lines.find((line) => line.startsWith(`${START_COOKIE}=`)) ?? "";
    expect(mark.split("; ")[0]).toBe(`${START_COOKIE}=${challenge}.${Date.now()}`);
    for (const attribute of ["Path=/api/app/google", `Max-Age=${START_COOKIE_MAX_AGE_S}`, "Secure", "HttpOnly"]) expect(mark.split("; ")).toContain(attribute);
    expect(mark).toMatch(/; SameSite=lax(;|$)/i);
    expect(START_COOKIE_MAX_AGE_S).toBe(600);
    // response.cookies.set rewrites the Set-Cookie headers: better-auth's state cookie must still be there
    expect(lines.some((line) => line.startsWith("__Secure-better-auth.state="))).toBe(true);
    // Sent back to done only (and the other routes of /api/app/google), never to the rest of the site
    const tab = new CookieJar();
    tab.take(response);
    expect(tab.headerFor("/api/app/google/done")).toContain(START_COOKIE);
    expect(tab.headerFor("/api/auth/callback/google")).not.toContain(START_COOKIE);
    expect(tab.headerFor("/fr")).not.toContain(START_COOKIE);
  });
});

describe("GET /api/app/google/done: only in the tab that started this sign-in, with the session Google just made", () => {
  it("takes the start cookie once, whatever the outcome", async () => {
    const challenge = await newChallenge();
    const flow = await tabSignIn(challenge, { sub: "g-1", email: "gina@test.fr" });
    expect(isHandoffToken((parseAppReturn(flow.app) as { token: string }).token)).toBe(true);
    const cleared = flow.finished.headers.getSetCookie().find((line) => line.startsWith(`${START_COOKIE}=`)) ?? "";
    expect(cleared.split("; ")).toEqual(expect.arrayContaining([`${START_COOKIE}=`, "Path=/api/app/google", "Max-Age=0"]));
    expect(flow.tab.names()).not.toContain(START_COOKIE);

    // done again in the same tab (the address replayed, the page reloaded): nothing more is handed over
    const again = await done(get(flow.location, flow.tab));
    expect(parseAppReturn(await appAddressOf(again))).toEqual({ error: "not_started_here" });
    expect(t.handoffs).toHaveLength(1);

    // A closed Google page clears it too
    const denied = await tabSignIn(await newChallenge(), "access_denied");
    expect(denied.tab.names()).not.toContain(START_COOKIE);
  });

  it("hands nothing over from a browser that is only signed in to the site (a link to done with someone else's challenge)", async () => {
    const victim = await signedInBrowser("g-victim", "victim@test.fr");
    expect(await signedInAs(victim)).toBe("victim@test.fr");
    const attacker = await newVerifier();

    const response = await done(get(`/api/app/google/done?challenge=${attacker.challenge}`, victim));
    expect(parseAppReturn(await appAddressOf(response))).toEqual({ error: "not_started_here" });
    expect(t.handoffs).toHaveLength(0);
    expect(t.handoffRows).toHaveLength(0);
    // The victim stays signed in in their own browser: done touches nothing else
    victim.take(response);
    expect(await signedInAs(victim)).toBe("victim@test.fr");
  });

  it("hands nothing over with the start cookie of another sign-in", async () => {
    const victim = await signedInBrowser("g-victim", "victim@test.fr");
    // The victim started a sign-in of their own (challenge Y) in this browser and left Google's page
    victim.take(await start(get(`/api/app/google/start?challenge=${await newChallenge()}`, victim)));
    expect(victim.names()).toContain(START_COOKIE);
    const attacker = await newVerifier();

    const response = await done(get(`/api/app/google/done?challenge=${attacker.challenge}`, victim));
    expect(parseAppReturn(await appAddressOf(response))).toEqual({ error: "not_started_here" });
    expect(t.handoffs).toHaveLength(0);
  });

  it("hands nothing over with an expired start cookie, even from a browser that would still send it", async () => {
    const attacker = await newVerifier();
    const marked = new CookieJar();
    marked.take(await start(get(`/api/app/google/start?challenge=${attacker.challenge}`, marked)));
    const mark = marked.value(START_COOKIE) ?? "";
    expect(mark).toMatch(new RegExp(`^${attacker.challenge}\\.\\d+$`));

    later(START_COOKIE_MAX_AGE_S * 1000 + 1000);
    // The browser has dropped it (Max-Age): only the session of a sign-in just made is left
    const browser = await signedInBrowser("g-victim", "victim@test.fr");
    expect(browser.names()).not.toContain(START_COOKIE);
    const dropped = await done(get(`/api/app/google/done?challenge=${attacker.challenge}`, browser));
    expect(parseAppReturn(await appAddressOf(dropped))).toEqual({ error: "not_started_here" });

    // A browser that keeps it after its Max-Age: the server reads its time too
    const stubborn = new CookieJar(true);
    stubborn.put(SESSION_COOKIE, browser.value(SESSION_COOKIE) ?? "");
    stubborn.put(START_COOKIE, mark, "/api/app/google");
    expect(stubborn.headerFor("/api/app/google/done")).toContain(START_COOKIE);
    const kept = await done(get(`/api/app/google/done?challenge=${attacker.challenge}`, stubborn));
    expect(parseAppReturn(await appAddressOf(kept))).toEqual({ error: "not_started_here" });
    expect(t.handoffs).toHaveLength(0);
  });

  it("hands nothing over for a session older than the sign-in (Google's page left, done opened from a link)", async () => {
    const victim = await signedInBrowser("g-victim", "victim@test.fr");
    later(FRESH_SESSION_MS + 1000);
    // The victim opened a link to start with the attacker's challenge, then left Google's page without signing in
    const attacker = await newVerifier();
    victim.take(await start(get(`/api/app/google/start?challenge=${attacker.challenge}`, victim)));

    const response = await done(get(`/api/app/google/done?challenge=${attacker.challenge}`, victim));
    expect(parseAppReturn(await appAddressOf(response))).toEqual({ error: "stale_session" });
    expect(t.handoffs).toHaveLength(0);
    expect(t.handoffRows).toHaveLength(0);
  });

  it("still hands over the new session in a tab that was already signed in (a Chrome tab shares Chrome's cookies)", async () => {
    const tab = await signedInBrowser("g-olga", "olga@test.fr");
    const oldToken = tab.value(SESSION_COOKIE);
    later(60 * 60 * 1000);

    const app = await newVerifier();
    const flow = await tabSignIn(app.challenge, { sub: "g-1", email: "gina@test.fr" }, tab);
    const { token } = parseAppReturn(flow.app) as { token: string };
    expect(isHandoffToken(token)).toBe(true);
    const handed = t.handoffs[0].cookies.find((cookie) => cookie.name === SESSION_COOKIE)?.value;
    expect(handed).toBeDefined();
    expect(handed).not.toBe(oldToken && decodeURIComponent(oldToken));

    const webView = new CookieJar();
    const exchanged = await webViewExchange(webView, JSON.stringify({ token, verifier: app.verifier }));
    expect(exchanged.status).toBe(200);
    webView.take(exchanged);
    expect(await signedInAs(webView)).toBe("gina@test.fr");
  });
});

describe("the whole sign-in, with the tab's and the WebView's own cookies", () => {
  it("signs the app's WebView in: tab (start, Google, callback, done), then the page's POST to exchange", async () => {
    const app = await newVerifier();
    const flow = await tabSignIn(app.challenge, { sub: "g-1", email: "gina@test.fr" });
    const { token } = parseAppReturn(flow.app) as { token: string };
    // The tab's cookies stayed in the tab
    const webView = new CookieJar();
    webView.put("__Secure-better-auth.session_data", "an-older-cache");
    expect(await signedInAs(webView)).toBeNull();

    const exchanged = await webViewExchange(webView, JSON.stringify({ token, verifier: app.verifier }));
    expect(exchanged.status).toBe(200);
    expect(await exchanged.json()).toEqual({ ok: true });
    expect(exchanged.headers.get("cache-control")).toBe("no-store");
    webView.take(exchanged);
    expect(webView.names()).toContain(SESSION_COOKIE);
    expect(webView.value("__Secure-better-auth.session_data")).not.toBe("an-older-cache");
    expect(await signedInAs(webView)).toBe("gina@test.fr");
    expect(t.handoffRows).toHaveLength(0);

    // Once: the same token again sets nothing
    const replayed = await webViewExchange(new CookieJar(), JSON.stringify({ token, verifier: app.verifier }));
    expect(replayed.status).toBe(400);
    expect(replayed.headers.getSetCookie()).toEqual([]);
  });

  it("sets nothing without the verifier that went through the sign-in (another app caught the address)", async () => {
    const app = await newVerifier();
    const flow = await tabSignIn(app.challenge, { sub: "g-1", email: "gina@test.fr" });
    const { token } = parseAppReturn(flow.app) as { token: string };
    const thief = new CookieJar();
    const response = await webViewExchange(thief, JSON.stringify({ token, verifier: randomHandoffToken() }));
    expect(response.status).toBe(400);
    expect(response.headers.getSetCookie()).toEqual([]);
    // And the token is gone: the app itself is sent back to the sign-in page rather than the thief trying again
    expect(t.handoffRows).toHaveLength(0);
  });

  it("login CSRF: the attacker's own token and verifier sign no other browser in, by link or by form", async () => {
    // The attacker signs in to their own account through the app's way and keeps the token and the verifier
    const attacker = await newVerifier();
    const flow = await tabSignIn(attacker.challenge, { sub: "g-attacker", email: "attacker@test.fr" });
    const { token } = parseAppReturn(flow.app) as { token: string };
    const victim = new CookieJar();

    // A link (any device, any browser): no cookie, the sign-in page
    const params = new URLSearchParams({ token, verifier: attacker.verifier, next: "/fr/profile" });
    const linked = exchangeGET(get(`/api/app/google/exchange?${params}`, victim));
    expect(linked.headers.get("location")).toBe(`${t.site}/auth/signin?error=google_app`);
    expect(linked.headers.getSetCookie()).toEqual([]);

    // A form or a fetch of another site: refused, whatever the body
    const body = JSON.stringify({ token, verifier: attacker.verifier });
    const sent: Record<string, string>[] = [
      { origin: "https://evil.example", "sec-fetch-site": "cross-site", "content-type": "text/plain" },
      { origin: "https://evil.example", "sec-fetch-site": "cross-site", "content-type": "application/x-www-form-urlencoded" },
      { origin: "null", "sec-fetch-site": "cross-site", "content-type": "text/plain" },
      // An old browser that sends no Origin with a form of another site
      { "content-type": "text/plain" },
      { origin: "https://evil.example", "sec-fetch-site": "cross-site", "content-type": "application/json" },
    ];
    for (const headers of sent) {
      const response = await exchangePOST(new NextRequest(`${t.site}/api/app/google/exchange`, { method: "POST", headers, body }));
      expect({ headers, status: response.status }).toEqual({ headers, status: 403 });
      victim.take(response);
    }
    expect(victim.names()).toEqual([]);
    expect(await signedInAs(victim)).toBeNull();

    // None of it used the token up: the attacker's own app is still the only place it works
    expect(t.handoffRows).toHaveLength(1);
    const own = new CookieJar();
    own.take(await webViewExchange(own, body));
    expect(await signedInAs(own)).toBe("attacker@test.fr");
  });
});
