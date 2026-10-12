import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Listener = (event: { url: string }) => void;

const mocks = vi.hoisted(() => ({
  platform: null as "android" | "ios" | null,
  /** Every listener added, in order; a removed one is no longer called. */
  listeners: [] as { name: string; listener: Listener; removed: boolean }[],
  removed: [] as string[],
  /** MainActivity in front (App.getState): false while another app (the bank's) or the tab covers it. */
  active: true,
  open: vi.fn(),
  assign: vi.fn(),
}));

vi.mock("./native-app", () => ({ nativePlatform: () => mocks.platform }));

const listen = (name: string, listener: Listener) => {
  const entry = { name, listener, removed: false };
  mocks.listeners.push(entry);
  return Promise.resolve({
    remove: async () => {
      entry.removed = true;
      mocks.removed.push(name);
    },
  });
};
vi.mock("@capacitor/app", () => ({ App: { addListener: listen, getState: async () => ({ isActive: mocks.active }) } }));
vi.mock("@capacitor/browser", () => ({ Browser: { addListener: listen, open: mocks.open } }));

import { isReturnClaimed, openExternalPage } from "./external-page";

const STRIPE = "https://checkout.stripe.com/c/pay/cs_test_1";
const isReturn = (url: string) => url.startsWith("com.software4u.sahafit://auth/billing");
const PAID = "com.software4u.sahafit://auth/billing?kind=checkout&status=success&session_id=cs_test_1";
const emit = (name: string, url = "") => {
  for (const entry of [...mocks.listeners]) if (entry.name === name && !entry.removed) entry.listener({ url });
};
const listening = (name: string) => mocks.listeners.filter((entry) => entry.name === name && !entry.removed).length;

beforeEach(() => {
  vi.useFakeTimers();
  mocks.platform = null;
  mocks.listeners = [];
  mocks.removed = [];
  mocks.active = true;
  mocks.open.mockReset().mockResolvedValue(undefined);
  mocks.assign.mockReset();
  vi.stubGlobal("window", { location: { assign: mocks.assign } });
});

afterEach(async () => {
  // The late deep link of a visit is forgotten before the next test
  await vi.runAllTimersAsync();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("a page of another site opened from SahaFit", () => {
  it("is simply visited on the website, as before", async () => {
    const onReturn = vi.fn();
    await expect(openExternalPage(STRIPE, { isReturn, onReturn })).resolves.toBe("page");
    expect(isReturnClaimed(PAID)).toBe(false);
    expect(mocks.assign).toHaveBeenCalledWith(STRIPE);
    expect(mocks.open).not.toHaveBeenCalled();
  });

  it("opens in a Chrome tab in the Android app, and hears the deep link back once", async () => {
    mocks.platform = "android";
    const onReturn = vi.fn();
    await expect(openExternalPage(STRIPE, { isReturn, onReturn })).resolves.toBe("tab");
    expect(mocks.open).toHaveBeenCalledWith({ url: STRIPE, toolbarColor: "#0f0f10" });
    expect(mocks.assign).not.toHaveBeenCalled();

    // Another address (the end of a Google sign-in) is not this visit's end
    emit("appUrlOpen", "com.software4u.sahafit://auth?token=x");
    expect(onReturn).not.toHaveBeenCalled();

    // The app's other listeners leave the link to this visit, before or after it is given it
    expect(isReturnClaimed(PAID)).toBe(true);
    emit("appUrlOpen", PAID);
    emit("resume");
    emit("browserFinished");
    await vi.advanceTimersByTimeAsync(2000);
    expect(onReturn).toHaveBeenCalledTimes(1);
    expect(onReturn).toHaveBeenCalledWith(PAID);
    expect(isReturnClaimed(PAID)).toBe(true);
    expect(isReturnClaimed("com.software4u.sahafit://auth/billing?kind=portal")).toBe(false);
    await vi.runAllTimersAsync();
    expect(mocks.removed.sort()).toEqual(["appUrlOpen", "browserFinished", "resume"]);
  });

  it("is told of a return without the deep link (tab closed by hand), after letting a late deep link win", async () => {
    mocks.platform = "android";
    const onReturn = vi.fn();
    await openExternalPage(STRIPE, { isReturn, onReturn });
    emit("browserFinished");
    emit("resume");
    await vi.advanceTimersByTimeAsync(500);
    expect(onReturn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(onReturn).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("ends the visit when Chrome says the tab finished with SahaFit already in front again", async () => {
    mocks.platform = "android";
    const onReturn = vi.fn();
    await openExternalPage(STRIPE, { isReturn, onReturn });
    emit("browserFinished");
    await vi.advanceTimersByTimeAsync(1000);
    expect(onReturn).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("keeps the visit when the bank's app only comes in front of the tab (3-D Secure), and hears the deep link after it", async () => {
    mocks.platform = "android";
    const onReturn = vi.fn();
    await openExternalPage(STRIPE, { isReturn, onReturn });
    // Chrome's tab is hidden by the bank's app: "finished" for the plugin, while SahaFit is not in front
    mocks.active = false;
    emit("browserFinished");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onReturn).not.toHaveBeenCalled();
    expect(listening("appUrlOpen")).toBe(1);

    // Back in the tab, the payment goes through: the return page opens the app
    mocks.active = true;
    emit("appUrlOpen", PAID);
    emit("resume");
    await vi.advanceTimersByTimeAsync(2000);
    expect(onReturn).toHaveBeenCalledExactlyOnceWith(PAID);
  });

  it("still hears, for a while, a deep link that comes after a return without it", async () => {
    mocks.platform = "android";
    const onReturn = vi.fn();
    await openExternalPage(STRIPE, { isReturn, onReturn });
    emit("resume");
    await vi.advanceTimersByTimeAsync(1000);
    expect(onReturn).toHaveBeenCalledExactlyOnceWith(null);
    expect(isReturnClaimed(PAID)).toBe(true);

    // The end of a Google sign-in is not this visit's
    emit("appUrlOpen", "com.software4u.sahafit://auth?token=x");
    expect(onReturn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    emit("appUrlOpen", PAID);
    emit("appUrlOpen", PAID);
    expect(onReturn).toHaveBeenCalledTimes(2);
    expect(onReturn).toHaveBeenLastCalledWith(PAID);
    expect(isReturnClaimed(PAID)).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(listening("appUrlOpen")).toBe(0);
  });

  it("forgets the late deep link after a few minutes, or when another page is opened", async () => {
    mocks.platform = "android";
    const first = vi.fn();
    await openExternalPage(STRIPE, { isReturn, onReturn: first });
    emit("resume");
    await vi.advanceTimersByTimeAsync(11 * 60_000);
    expect(listening("appUrlOpen")).toBe(0);
    // Nothing here waits any more: a link of another visit (the app closed meanwhile) is left to the app
    expect(isReturnClaimed("com.software4u.sahafit://auth/billing?kind=checkout&status=success&session_id=cs_test_9")).toBe(false);
    emit("appUrlOpen", PAID);
    expect(first).toHaveBeenCalledExactlyOnceWith(null);

    const second = vi.fn();
    await openExternalPage(STRIPE, { isReturn, onReturn: second });
    emit("resume");
    await vi.advanceTimersByTimeAsync(1000);
    const third = vi.fn();
    await openExternalPage("https://billing.stripe.com/p/session/x", { isReturn, onReturn: third });
    // Only the page opened last is told
    emit("appUrlOpen", PAID);
    expect(second).toHaveBeenCalledExactlyOnceWith(null);
    expect(third).toHaveBeenCalledExactlyOnceWith(PAID);
  });

  it("falls back to the phone's browser when the app has no browser plugin", async () => {
    mocks.platform = "android";
    mocks.open.mockRejectedValue(new Error("Browser plugin is not implemented on android"));
    const onReturn = vi.fn();
    await expect(openExternalPage(STRIPE, { isReturn, onReturn })).resolves.toBe("tab");
    expect(mocks.assign).toHaveBeenCalledWith(STRIPE);
    emit("resume");
    await vi.advanceTimersByTimeAsync(1000);
    expect(onReturn).toHaveBeenCalledWith(null);
  });
});
