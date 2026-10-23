import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ assign: vi.fn(), open: vi.fn(), store: new Map<string, string>() }));

vi.mock("@capacitor/browser", () => ({ Browser: { open: mocks.open, close: vi.fn() } }));
vi.mock("@/shared/lib/native/native-app", () => ({ nativePlatform: () => "android" }));

import { APP_RETURN_URL, handoffChallenge, isHandoffToken, randomHandoffToken } from "../lib/app-google-handoff";
import { finishAppGoogleSignIn, startAppGoogleSignIn } from "./app-google-sign-in";

const PENDING_KEY = "sahafit:google-handoff";
const pending = () => JSON.stringify({ verifier: randomHandoffToken(), next: "/fr/profile", at: Date.now() });

beforeEach(() => {
  mocks.assign.mockReset();
  mocks.open.mockReset();
  mocks.store.clear();
  vi.stubGlobal("window", { location: { assign: mocks.assign, origin: "https://saha-fit.com" } });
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

  it("still ends the sign-in with its own address, once", () => {
    mocks.store.set(PENDING_KEY, pending());
    const token = randomHandoffToken();
    finishAppGoogleSignIn(`${APP_RETURN_URL}?token=${token}`);
    const exchange = new RegExp(`^/api/app/google/exchange\\?token=${token}&verifier=`);
    expect(mocks.assign).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(exchange));
    expect(mocks.store.has(PENDING_KEY)).toBe(false);

    mocks.store.set(PENDING_KEY, pending());
    finishAppGoogleSignIn(`${APP_RETURN_URL}?error=no_session`);
    expect(mocks.assign).toHaveBeenLastCalledWith("/auth/signin?error=google_app");
  });

  it("shows why better-auth refused the sign-in when the sign-in page explains it, and nothing for a closed page", () => {
    for (const [error, shown] of [
      ["account_not_linked", "account_not_linked"],
      ["BANNED_USER", "banned"],
      ["invalid_code", "google_app"],
    ]) {
      mocks.store.set(PENDING_KEY, pending());
      finishAppGoogleSignIn(`${APP_RETURN_URL}?error=${error}`);
      expect(mocks.assign).toHaveBeenLastCalledWith(`/auth/signin?error=${shown}`);
    }
    mocks.assign.mockReset();
    mocks.store.set(PENDING_KEY, pending());
    finishAppGoogleSignIn(`${APP_RETURN_URL}?error=access_denied`);
    expect(mocks.assign).not.toHaveBeenCalled();
  });
});
