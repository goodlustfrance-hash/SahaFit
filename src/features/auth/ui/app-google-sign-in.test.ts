import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ assign: vi.fn(), open: vi.fn(), fetch: vi.fn(), store: new Map<string, string>() }));

vi.mock("@capacitor/browser", () => ({ Browser: { open: mocks.open, close: vi.fn() } }));
vi.mock("@/shared/lib/native/native-app", () => ({ nativePlatform: () => "android" }));

import { APP_RETURN_URL, handoffChallenge, isHandoffToken, randomHandoffToken } from "../lib/app-google-handoff";
import { finishAppGoogleSignIn, startAppGoogleSignIn } from "./app-google-sign-in";

const PENDING_KEY = "sahafit:google-handoff";
const pending = () => JSON.stringify({ verifier: randomHandoffToken(), next: "/fr/profile", at: Date.now() });

beforeEach(() => {
  mocks.assign.mockReset();
  mocks.open.mockReset();
  mocks.fetch.mockReset();
  mocks.fetch.mockImplementation(async () => Response.json({ ok: true }));
  mocks.store.clear();
  vi.stubGlobal("window", { location: { assign: mocks.assign, origin: "https://saha-fit.com" } });
  vi.stubGlobal("fetch", mocks.fetch);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => mocks.store.get(key) ?? null,
    setItem: (key: string, value: string) => void mocks.store.set(key, value),
    removeItem: (key: string) => void mocks.store.delete(key),
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("the start of the app's Google sign-in", () => {
  it("opens the site's start address in the browser tab, with the challenge of a verifier kept in the app", async () => {
    await startAppGoogleSignIn("https://saha-fit.com/fr/programs/x?tab=1");
    const pending = JSON.parse(mocks.store.get(PENDING_KEY) ?? "null") as { verifier: string; next: string };
    expect(isHandoffToken(pending.verifier)).toBe(true);
    expect(pending.next).toBe("/fr/programs/x?tab=1");
    // The tab starts the sign-in itself, so better-auth's state cookie is set in the tab, where the callback reads it:
    // nothing is asked of better-auth from the app
    expect(mocks.open).toHaveBeenCalledExactlyOnceWith({
      url: `https://saha-fit.com/api/app/google/start?challenge=${await handoffChallenge(pending.verifier)}`,
      presentationStyle: "popover",
    });
  });

  it("keeps only a page of the site to land on", async () => {
    await startAppGoogleSignIn("https://evil.example/fr/profile");
    expect(JSON.parse(mocks.store.get(PENDING_KEY) ?? "null")).toMatchObject({ next: "/" });
  });
});

describe("the end of the app's Google sign-in", () => {
  it("leaves a sign-in in progress alone when the app is opened back from a payment", () => {
    const saved = pending();
    mocks.store.set(PENDING_KEY, saved);
    finishAppGoogleSignIn(`${APP_RETURN_URL}/billing?kind=checkout&status=success&session_id=cs_test_1`);
    finishAppGoogleSignIn(`${APP_RETURN_URL}/billing?kind=portal`);
    expect(mocks.assign).not.toHaveBeenCalled();
    expect(mocks.store.get(PENDING_KEY)).toBe(saved);
  });

  it("posts the token and the verifier from the page (JSON, same origin), then goes to the page the member was going to", async () => {
    const verifier = randomHandoffToken();
    mocks.store.set(PENDING_KEY, JSON.stringify({ verifier, next: "/fr/programs/x?tab=1", at: Date.now() }));
    const token = randomHandoffToken();
    await finishAppGoogleSignIn(`${APP_RETURN_URL}?token=${token}`);
    expect(mocks.fetch).toHaveBeenCalledExactlyOnceWith("/api/app/google/exchange", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, verifier }),
    });
    expect(mocks.assign).toHaveBeenCalledExactlyOnceWith("/fr/programs/x?tab=1");
    expect(mocks.store.has(PENDING_KEY)).toBe(false);
    // Never a link that would carry the token and the verifier
    expect(mocks.assign.mock.calls.flat().join(" ")).not.toContain(token);
  });

  it("trades the same address once when the phone gives it twice (launch address, then appUrlOpen)", async () => {
    mocks.store.set(PENDING_KEY, pending());
    const address = `${APP_RETURN_URL}?token=${randomHandoffToken()}`;
    await Promise.all([finishAppGoogleSignIn(address), finishAppGoogleSignIn(address)]);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.assign).toHaveBeenCalledExactlyOnceWith("/fr/profile");
  });

  it("goes to the sign-in page's error when the server refuses the token or cannot be reached", async () => {
    mocks.fetch.mockResolvedValueOnce(Response.json({ error: "INVALID_HANDOFF" }, { status: 400 }));
    mocks.store.set(PENDING_KEY, pending());
    await finishAppGoogleSignIn(`${APP_RETURN_URL}?token=${randomHandoffToken()}`);
    expect(mocks.assign).toHaveBeenLastCalledWith("/auth/signin?error=google_app");

    mocks.fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    mocks.store.set(PENDING_KEY, pending());
    await finishAppGoogleSignIn(`${APP_RETURN_URL}?token=${randomHandoffToken()}`);
    expect(mocks.assign).toHaveBeenLastCalledWith("/auth/signin?error=google_app");
    expect(mocks.assign).toHaveBeenCalledTimes(2);
  });

  it("lands only on a page of the site, whatever the stored sign-in says", async () => {
    mocks.store.set(PENDING_KEY, JSON.stringify({ verifier: randomHandoffToken(), next: "//evil.example", at: Date.now() }));
    await finishAppGoogleSignIn(`${APP_RETURN_URL}?token=${randomHandoffToken()}`);
    expect(mocks.assign).toHaveBeenCalledExactlyOnceWith("/");
  });

  it("does nothing without a sign-in in progress (a link from elsewhere with someone else's token)", async () => {
    await finishAppGoogleSignIn(`${APP_RETURN_URL}?token=${randomHandoffToken()}`);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.assign).not.toHaveBeenCalled();
  });

  it("still ends a failed sign-in on the sign-in page", async () => {
    mocks.store.set(PENDING_KEY, pending());
    await finishAppGoogleSignIn(`${APP_RETURN_URL}?error=no_session`);
    expect(mocks.assign).toHaveBeenLastCalledWith("/auth/signin?error=google_app");
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("shows why better-auth refused the sign-in when the sign-in page explains it, and nothing for a closed page", async () => {
    for (const [error, shown] of [
      ["account_not_linked", "account_not_linked"],
      ["BANNED_USER", "banned"],
      ["invalid_code", "google_app"],
    ]) {
      mocks.store.set(PENDING_KEY, pending());
      await finishAppGoogleSignIn(`${APP_RETURN_URL}?error=${error}`);
      expect(mocks.assign).toHaveBeenLastCalledWith(`/auth/signin?error=${shown}`);
    }
    mocks.assign.mockReset();
    mocks.store.set(PENDING_KEY, pending());
    await finishAppGoogleSignIn(`${APP_RETURN_URL}?error=access_denied`);
    expect(mocks.assign).not.toHaveBeenCalled();
  });
});
