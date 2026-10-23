import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kBroadcastChannel, kFocusManager, kOnlineManager } from "better-auth/client";

vi.mock("@/features/auth/lib/better-auth", () => ({ auth: {} }));

const fetchMock = vi.fn(async (_input: RequestInfo | URL) => Response.json(null));
const sessionRequests = () => fetchMock.mock.calls.filter(([input]) => String(input instanceof Request ? input.url : input).includes("/get-session")).length;
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockClear();
  // better-auth keeps its focus and online managers on globalThis: each test starts without them, as a page does
  for (const key of [kFocusManager, kOnlineManager, kBroadcastChannel]) delete (globalThis as Record<symbol, unknown>)[key];
  vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { origin: "https://saha-fit.com" } }));
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe("the session of the website's auth client", () => {
  it("is read when the page loads, not again each time the page is shown or comes back online (as with 1.2.9)", async () => {
    const { authClient } = await import("./auth-client");
    const stop = authClient.$store.atoms.session.subscribe(() => undefined);
    await vi.waitFor(() => expect(sessionRequests()).toBe(1));

    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("offline"));
    window.dispatchEvent(new Event("online"));
    await settle();
    expect(sessionRequests()).toBe(1);

    // After an account endpoint (sign-in, update-user...) better-auth still reads it again
    authClient.$store.notify("$sessionSignal");
    await vi.waitFor(() => expect(sessionRequests()).toBe(2));
    stop();
  });

  it("still tells better-auth whether the device is online", async () => {
    await import("./auth-client");
    const manager = (globalThis as Record<symbol, { isOnline: boolean }>)[kOnlineManager];
    expect(manager.isOnline).toBe(true);
    vi.stubGlobal("navigator", { onLine: false });
    expect(manager.isOnline).toBe(false);
  });
});
