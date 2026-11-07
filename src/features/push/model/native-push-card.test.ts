import { afterEach, describe, expect, it, vi } from "vitest";

import { ConnectionError, NATIVE_PUSH_CHECK_TIMEOUT_MS, nativePushCard, outcomeValue, shortErrorCode, within } from "./native-push-card";

import type { NativePushFacts } from "./native-push-card";

/**
 * The card "Notifications on this device" in the store app: the Android app always says something after its check,
 * the iPhone app shows nothing unless its notifications work (App Store guideline 2.1).
 */

const working: Omit<NativePushFacts, "platform"> = { appHasPush: true, server: { value: true }, permission: { value: "off" } };

/** Every way the check can fail, with the Android card it gives. */
const FAILURES: Array<{ name: string; facts: Omit<NativePushFacts, "platform">; android: unknown }> = [
  {
    name: "a build without its Firebase config (no SahaFitPush/fcm)",
    facts: { appHasPush: false },
    android: { state: "unavailable", reason: "app", code: null },
  },
  {
    name: "a server that says native false",
    facts: { ...working, server: { value: false }, permission: undefined },
    android: { state: "unavailable", reason: "server", code: "native false" },
  },
  {
    name: "a server that answers 503",
    facts: { ...working, server: { error: new Error("HTTP 503") }, permission: undefined },
    android: { state: "unavailable", reason: "server", code: "HTTP 503" },
  },
  {
    name: "a server that answers something else than JSON",
    facts: { ...working, server: { error: new SyntaxError("Unexpected token '<'") }, permission: undefined },
    android: { state: "unavailable", reason: "server", code: "SyntaxError: Unexpected token '<'" },
  },
  {
    name: "a network that fails (fetch rejected)",
    facts: { ...working, server: { error: new ConnectionError(new TypeError("Failed to fetch")) }, permission: undefined },
    android: { state: "unavailable", reason: "network", code: "TypeError: Failed to fetch" },
  },
  {
    name: "a server that never answers (a weak signal)",
    facts: { ...working, server: "timeout", permission: undefined },
    android: { state: "unavailable", reason: "network", code: "timeout" },
  },
  {
    name: "a plugin that throws",
    facts: { ...working, permission: { error: { code: "UNIMPLEMENTED", message: "\"PushNotifications\" plugin is not implemented on android" } } },
    android: { state: "unavailable", reason: "plugin", code: "UNIMPLEMENTED: \"PushNotifications\" plugin is not implemented on android" },
  },
  {
    name: "a plugin that never answers",
    facts: { ...working, permission: "timeout" },
    android: { state: "unavailable", reason: "timeout", code: "timeout" },
  },
];

describe("native push card", () => {
  it("shows the phone's state when everything works, on Android and on iPhone", () => {
    for (const platform of ["android", "ios"] as const) {
      for (const state of ["off", "on", "denied"] as const) {
        expect(nativePushCard({ platform, ...working, permission: { value: state } })).toEqual({ state });
      }
    }
  });

  it("explains every failure in the Android app, with the reason and a short code", () => {
    for (const { name, facts, android } of FAILURES) {
      expect({ name, card: nativePushCard({ platform: "android", ...facts }) }).toEqual({ name, card: android });
    }
  });

  it("never sends the Galaxy Store build to saha-fit.com/android: no card for a build without push (Samsung rules 1.1.8, 3.2.2)", () => {
    expect(nativePushCard({ platform: "android", galaxyStore: true, appHasPush: false })).toEqual({ state: "hidden" });
    // The site's APK still says to update it, with the link
    expect(nativePushCard({ platform: "android", galaxyStore: false, appHasPush: false })).toEqual({
      state: "unavailable",
      reason: "app",
      code: null,
    });
  });

  it("explains every other failure in the Galaxy Store build like in the site's APK, with a retry", () => {
    for (const { name, facts, android } of FAILURES.filter((failure) => failure.facts.appHasPush)) {
      expect({ name, card: nativePushCard({ platform: "android", galaxyStore: true, ...facts }) }).toEqual({ name, card: android });
    }
    for (const state of ["off", "on", "denied"] as const) {
      expect(nativePushCard({ platform: "android", galaxyStore: true, ...working, permission: { value: state } })).toEqual({ state });
    }
  });

  it("keeps the iPhone app without any card on every failure (App Store guideline 2.1)", () => {
    for (const { name, facts } of FAILURES) {
      expect({ name, card: nativePushCard({ platform: "ios", ...facts }) }).toEqual({ name, card: { state: "hidden" } });
    }
  });

  it("reports the first step that failed: no server or plugin answer is read after it", () => {
    // A server that says no is the reason even if the plugin was asked and failed too
    const both = { platform: "android", appHasPush: true, server: { value: false }, permission: { error: new Error("boom") } } as const;
    expect(nativePushCard(both)).toMatchObject({ reason: "server" });
    // Without the push token the plugin is never the reason (it is not even called: it would stop the app)
    expect(nativePushCard({ ...both, appHasPush: false })).toMatchObject({ reason: "app" });
    // Steps the check did not reach read as no answer
    expect(nativePushCard({ platform: "android", appHasPush: true })).toMatchObject({ reason: "network", code: "timeout" });
    expect(nativePushCard({ platform: "android", appHasPush: true, server: { value: true } })).toMatchObject({ reason: "timeout" });
  });

  it("gives nothing outside the Android and iPhone apps: the website keeps its own Web Push card", () => {
    for (const facts of [working, ...FAILURES.map((failure) => failure.facts)]) {
      expect(nativePushCard({ platform: null, ...facts })).toEqual({ state: "hidden" });
    }
  });

  it("reads a step's value only when it answered", () => {
    expect(outcomeValue({ value: true })).toBe(true);
    expect(outcomeValue({ value: false })).toBe(false);
    expect(outcomeValue({ error: new Error("x") })).toBeUndefined();
    expect(outcomeValue("timeout")).toBeUndefined();
    expect(outcomeValue(undefined)).toBeUndefined();
  });
});

describe("a step within the check's time", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("gives the value or the error of a step that answers", async () => {
    expect(await within(Promise.resolve("on"), 1_000)).toEqual({ value: "on" });
    const error = new Error("denied by the bridge");
    expect(await within(Promise.reject(error), 1_000)).toEqual({ error });
  });

  it("tells a request that never reached SahaFit from one the server answered", () => {
    const facts = (error: unknown) => ({ platform: "android", appHasPush: true, server: { error } }) as const;
    expect(nativePushCard(facts(new ConnectionError(new TypeError("Network request failed"))))).toMatchObject({ reason: "network" });
    expect(nativePushCard(facts(new ConnectionError(undefined)))).toMatchObject({ reason: "network", code: "unknown" });
    // A TypeError that did not come from fetch() itself (a body read as null) is the server's answer
    expect(nativePushCard(facts(new TypeError("Cannot read properties of null")))).toMatchObject({ reason: "server" });
    expect(nativePushCard(facts(new Error("HTTP 502")))).toMatchObject({ reason: "server", code: "HTTP 502" });
  });

  it("ends as a timeout when the plugin never answers, instead of a card left checking", async () => {
    vi.useFakeTimers();
    const outcome = within(new Promise(() => undefined), NATIVE_PUSH_CHECK_TIMEOUT_MS);
    await vi.advanceTimersByTimeAsync(NATIVE_PUSH_CHECK_TIMEOUT_MS - 1);
    let settled = false;
    void outcome.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await outcome).toBe("timeout");
  });

  it("ends at once, without a timer left, when the check is given up (the card closed)", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const outcome = within(new Promise(() => undefined), NATIVE_PUSH_CHECK_TIMEOUT_MS, controller.signal);
    expect(vi.getTimerCount()).toBe(1);
    controller.abort();
    expect(vi.getTimerCount()).toBe(0);
    expect(await outcome).toEqual({ error: controller.signal.reason });
    // Already given up: never started
    expect(await within(Promise.resolve("on"), 1_000, controller.signal)).toEqual({ error: controller.signal.reason });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves no timer behind once the step answered", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    expect(await within(Promise.resolve("off"), 1_000, controller.signal)).toEqual({ value: "off" });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("short technical code", () => {
  it("names the error by its code or class and its message", () => {
    expect(shortErrorCode(new Error("registration timeout"))).toBe("registration timeout");
    expect(shortErrorCode(new TypeError("Failed to fetch"))).toBe("TypeError: Failed to fetch");
    expect(shortErrorCode({ code: "UNIMPLEMENTED", message: "Not implemented on android." })).toBe("UNIMPLEMENTED: Not implemented on android.");
    // The message already says its code: once
    expect(shortErrorCode({ code: "SERVICE_NOT_AVAILABLE", message: "SERVICE_NOT_AVAILABLE" })).toBe("SERVICE_NOT_AVAILABLE");
    expect(shortErrorCode({ error: "java.io.IOException: AUTHENTICATION_FAILED" })).toBe("java.io.IOException: AUTHENTICATION_FAILED");
    expect(shortErrorCode("plain text")).toBe("plain text");
    expect(shortErrorCode({ code: 42 })).toBe("42");
  });

  it("says unknown when there is nothing to show", () => {
    for (const error of [undefined, null, 0, "", "   ", {}, new Error("")]) expect(shortErrorCode(error)).toBe("unknown");
  });

  it("keeps at most 80 characters on one line", () => {
    const code = shortErrorCode(new Error(`Default FirebaseApp is not initialized in this process.\n\n${"Make sure to call it first. ".repeat(5)}`));
    expect(code).toHaveLength(80);
    expect(code.endsWith("…")).toBe(true);
    expect(code).not.toMatch(/\n|\s{2}/);
    expect(code.startsWith("Default FirebaseApp is not initialized in this process. Make sure")).toBe(true);
  });

  it("leaves out what could be private: links' paths, e-mail addresses, keys and tokens", () => {
    const fcmToken = "dXk3Yp0aQ1u:APA91bHqL8x2kC0rT5vZ7mN3wE9sD4fG6hJ1kL2zX8cV0bN5mQ7wE3rT9yU1iO4pA6sD8fG2hJ";
    const cases: Array<[unknown, string]> = [
      [new Error("Loading chunk 812 failed. (https://saha-fit.com/_next/static/chunks/812.js?token=abc)"), "Loading chunk 812 failed. (saha-fit.com"],
      [new Error("signed in as member@example.com"), "signed in as [email]"],
      [new Error("rejected key=AIzaSyA1b2C3d4E5f6G7h8I9j0"), "rejected key=…"],
      [new Error("Authorization: Bearer abc.def.ghi"), "Authorization=…"],
      [new Error("sent with Bearer abc.def.ghi"), "sent with Bearer …"],
      [new Error(`registration: bad token ${fcmToken}`), "registration: bad token …"],
      [new Error("jwt eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sig"), "jwt ….….sig"],
    ];
    for (const [error, code] of cases) expect(shortErrorCode(error)).toBe(code);
    expect(shortErrorCode(new Error(`token ${fcmToken}`))).not.toContain("APA91");
  });

  it("keeps error codes, class names and app ids, which are not secrets", () => {
    for (const text of ["MISSING_INSTANCEID_SERVICE", "java.lang.IllegalStateException", "process com.software4u.sahafit", "token not saved: HTTP 401"]) {
      expect(shortErrorCode(new Error(text))).toBe(text);
    }
  });
});
