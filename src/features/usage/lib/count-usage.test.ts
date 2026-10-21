import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { countUsage, USAGE_ENDPOINT } from "./count-usage";

const mocks = vi.hoisted(() => ({ native: false, sendBeacon: vi.fn(), fetch: vi.fn() }));

vi.mock("@/shared/lib/native/native-app", () => ({ isNativeApp: () => mocks.native }));

beforeEach(() => {
  mocks.native = false;
  mocks.sendBeacon.mockReset().mockReturnValue(true);
  mocks.fetch.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("window", {});
  vi.stubGlobal("navigator", { sendBeacon: mocks.sendBeacon });
  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const sentBody = async () => JSON.parse(await (mocks.sendBeacon.mock.calls[0][1] as Blob).text()) as unknown;

describe("countUsage", () => {
  it("sends the event and its label in a JSON beacon, and nothing else", async () => {
    countUsage("paywall", "gps");
    expect(mocks.sendBeacon).toHaveBeenCalledTimes(1);
    expect(mocks.sendBeacon.mock.calls[0][0]).toBe(USAGE_ENDPOINT);
    expect((mocks.sendBeacon.mock.calls[0][1] as Blob).type).toBe("application/json");
    expect(await sentBody()).toEqual({ event: "paywall", label: "gps" });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("falls back to a kept-alive request without cookies when the beacon is refused", () => {
    mocks.sendBeacon.mockReturnValue(false);
    countUsage("visit", "direct");
    mocks.sendBeacon.mockImplementation(() => {
      throw new TypeError("not allowed");
    });
    countUsage("visit", "direct");
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    expect(mocks.fetch.mock.calls[0]).toEqual([
      USAGE_ENDPOINT,
      expect.objectContaining({ method: "POST", keepalive: true, credentials: "omit", body: JSON.stringify({ event: "visit", label: "direct" }) }),
    ]);
  });

  it("sends nothing inside the store apps, nor during the server render", () => {
    mocks.native = true;
    countUsage("guest_start", "builder");
    mocks.native = false;
    vi.stubGlobal("window", undefined);
    countUsage("guest_start", "builder");
    expect(mocks.sendBeacon).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("never fails the page when the request fails", async () => {
    mocks.sendBeacon.mockReturnValue(false);
    mocks.fetch.mockRejectedValue(new Error("offline"));
    expect(() => countUsage("offers", "fridge")).not.toThrow();
    await Promise.resolve();
  });
});
