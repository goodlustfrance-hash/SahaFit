import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PAID = "com.software4u.sahafit://auth/billing?kind=checkout&status=success&session_id=cs_test_1";
const PAID_PAGE = "/fr/abonnement?checkout=success&session_id=cs_test_1";
const CREDITS = "com.software4u.sahafit://auth/billing?kind=credits&status=success&session_id=cs_test_2";
const PORTAL = "com.software4u.sahafit://auth/billing?kind=portal";
const KEY = "sahafit:payment-return";
const MINUTE = 60 * 1000;
const local = new Map<string, string>();
const session = new Map<string, string>();
const claimed = vi.hoisted(() => ({ links: new Set<string>() }));

vi.mock("@/shared/lib/native/external-page", () => ({ isReturnClaimed: (url: string) => claimed.links.has(url) }));

const storage = (store: Map<string, string>) => ({
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
});

const failing = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("SecurityError");
  },
};

/** A page loaded again in the same WebView: new modules, the same session and local storage. */
async function loadPage() {
  vi.resetModules();
  return import("./launch-return");
}

/** Android recreated the activity: a new WebView (new modules, an empty session storage), the same local storage. */
async function recreateActivity() {
  session.clear();
  return loadPage();
}

beforeEach(() => {
  local.clear();
  session.clear();
  claimed.links.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-12T10:00:00Z"));
  vi.stubGlobal("localStorage", storage(local));
  vi.stubGlobal("sessionStorage", storage(session));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the payment deep link that launched the Android app", () => {
  it("opens its page once, not again when the page is loaded again", async () => {
    let page = await loadPage();
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBe(PAID_PAGE);
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBeNull();
    page = await loadPage();
    expect(page.takeLaunchReturnPath(PAID, "en")).toBeNull();
  });

  it("opens it once when a cold start hands it over both as the launch address and as an event", async () => {
    let page = await loadPage();
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBe(PAID_PAGE);
    expect(page.unclaimedReturnPath(PAID, "fr")).toBeNull();
    expect(page.unclaimedReturnPath(CREDITS, "fr")).toBe("/fr/profile?credits=success&session_id=cs_test_2#credits");
    expect(page.takeLaunchReturnPath(CREDITS, "fr")).toBeNull();
    page = await loadPage();
    expect(page.unclaimedReturnPath(PAID, "fr")).toBeNull();
  });

  it("is not opened again by a recreated activity, by either way", async () => {
    let page = await loadPage();
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBe(PAID_PAGE);
    expect(page.unclaimedReturnPath(PORTAL, "es")).toBe("/es/abonnement");
    expect(Object.keys(JSON.parse(local.get(KEY) ?? "{}"))).toEqual(["cs_test_1", PORTAL]);
    vi.setSystemTime(Date.now() + 29 * MINUTE);
    page = await recreateActivity();
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBeNull();
    expect(page.unclaimedReturnPath(PAID, "fr")).toBeNull();
    expect(page.takeLaunchReturnPath(PORTAL, "es")).toBeNull();
  });

  it("knows a payment by its Checkout session, whatever the address", async () => {
    const samePayment = "com.software4u.sahafit://auth/billing/?session_id=cs_test_1&status=success&kind=checkout";
    const page = await loadPage();
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBe(PAID_PAGE);
    expect(page.unclaimedReturnPath(samePayment, "fr")).toBeNull();
    expect(page.unclaimedReturnPath(PAID.replace("cs_test_1", "cs_test_3"), "fr")).toBe(PAID_PAGE.replace("cs_test_1", "cs_test_3"));
  });

  it("forgets it after 30 minutes in a new WebView, never on a reload of the same one", async () => {
    let page = await loadPage();
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBe(PAID_PAGE);
    vi.setSystemTime(Date.now() + 31 * MINUTE);
    page = await loadPage();
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBeNull();
    page = await recreateActivity();
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBe(PAID_PAGE);
    expect(page.unclaimedReturnPath(PAID, "fr")).toBeNull();
    // The marks past their time are dropped from the local storage
    vi.setSystemTime(Date.now() + 31 * MINUTE);
    page = await recreateActivity();
    expect(page.unclaimedReturnPath(PORTAL, "fr")).toBe("/fr/abonnement");
    expect(Object.keys(JSON.parse(local.get(KEY) ?? "{}"))).toEqual([PORTAL]);
  });

  it("never opens another address, nor remembers it", async () => {
    const page = await loadPage();
    expect(page.takeLaunchReturnPath("com.software4u.sahafit://auth?token=abc", "fr")).toBeNull();
    expect(page.takeLaunchReturnPath("https://saha-fit.com/fr/abonnement", "fr")).toBeNull();
    expect(local.size + session.size).toBe(0);
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBe(PAID_PAGE);
  });

  it("still opens it once per page without storage", async () => {
    vi.stubGlobal("localStorage", failing);
    vi.stubGlobal("sessionStorage", failing);
    let page = await loadPage();
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBe(PAID_PAGE);
    expect(page.unclaimedReturnPath(PAID, "fr")).toBeNull();
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBeNull();
    // Nothing could be kept for the next page: it opens it once too
    page = await loadPage();
    expect(page.unclaimedReturnPath(PAID, "fr")).toBe(PAID_PAGE);
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBeNull();
  });

  it("reads a damaged mark as none", async () => {
    local.set(KEY, "not json");
    session.set(KEY, JSON.stringify({ cs_test_1: "soon" }));
    const page = await loadPage();
    expect(page.takeLaunchReturnPath(PAID, "fr")).toBe(PAID_PAGE);
    expect(JSON.parse(local.get(KEY) ?? "{}")).toEqual({ cs_test_1: Date.now() });
  });
});

describe("a payment deep link heard by the app (Android started it again in its task)", () => {
  it("opens its page when no page opened from here takes it", async () => {
    const { unclaimedReturnPath } = await loadPage();
    expect(unclaimedReturnPath(PAID, "ar")).toBe("/ar/abonnement?checkout=success&session_id=cs_test_1");
    expect(unclaimedReturnPath("com.software4u.sahafit://auth/billing?kind=credits&status=cancel", "fr")).toBe("/fr/profile#credits");
  });

  it("leaves it to the page that opened Stripe, and ignores the end of a Google sign-in", async () => {
    const { unclaimedReturnPath } = await loadPage();
    claimed.links.add(PAID);
    expect(unclaimedReturnPath(PAID, "fr")).toBeNull();
    expect(unclaimedReturnPath("com.software4u.sahafit://auth?token=abc", "fr")).toBeNull();
    expect(local.size + session.size).toBe(0);
  });
});
