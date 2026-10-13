import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "@capacitor/core";

/**
 * The real Capacitor core and push plugin over a fake Android bridge: what the app's page runs on the phone. The plugin
 * proxy answers every property, "then" included: a promise resolved with it called PushNotifications.then(), which the
 * native side does not implement, and nativePushState() never settled (the Android card stayed empty).
 */

interface NativeCall {
  method: string;
  options: unknown;
}

const PROMISE_METHODS = ["checkPermissions", "requestPermissions", "register", "unregister", "createChannel", "removeAllListeners"];

/** Capacitor's own object (window.Capacitor), where an app's bridge puts the plugins' headers and its native calls. */
const runtime = (globalThis as unknown as { Capacitor: Record<string, unknown> }).Capacitor;

let calls: NativeCall[] = [];
let receive = "prompt";

/** Settles within 1 s, or says it never does (the bug). */
const settled = <T>(promise: Promise<T>) =>
  Promise.race([promise, new Promise<"never settles">((resolve) => setTimeout(() => resolve("never settles"), 1000))]);

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

beforeAll(() => {
  // Read once, when the plugin registers (the first call), like in the Android app built with the push plugin
  runtime.PluginHeaders = [
    {
      name: "PushNotifications",
      methods: [...PROMISE_METHODS.map((name) => ({ name, rtype: "promise" })), { name: "addListener", rtype: "callback" }],
    },
  ];
  runtime.nativePromise = async (_plugin: string, method: string, options: unknown) => {
    calls.push({ method, options });
    return method === "checkPermissions" || method === "requestPermissions" ? { receive } : undefined;
  };
  runtime.nativeCallback = (_plugin: string, method: string, options: unknown) => {
    calls.push({ method, options });
    return `callback-${calls.length}`;
  };
});

beforeEach(() => {
  calls = [];
  receive = "prompt";
  // What makes Capacitor's platform "android"
  vi.stubGlobal("androidBridge", { postMessage: () => undefined });
  vi.stubGlobal("localStorage", memoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("native push over the real Capacitor bridge", () => {
  it("reads the phone's permission instead of waiting forever (PushNotifications.then)", async () => {
    const { nativePushState } = await import("./native-push");
    expect(await settled(nativePushState())).toBe("off");
    expect(calls).toEqual([{ method: "checkPermissions", options: undefined }]);
  });

  it("answers denied, and on only with a saved token", async () => {
    const { nativePushState } = await import("./native-push");
    receive = "denied";
    expect(await settled(nativePushState())).toBe("denied");
    receive = "granted";
    expect(await settled(nativePushState())).toBe("off");
    localStorage.setItem("sahafit:native-push-token", "fcm-token");
    expect(await settled(nativePushState())).toBe("on");
  });

  it("turns off and starts without waiting forever either", async () => {
    // The app's WebView: a window, and the user agent of a build with its Firebase config
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 14) SahaFit SahaFitPush/fcm" });
    const { disableNativePush, enableNativePush, startNativePush } = await import("./native-push");
    expect(await settled(disableNativePush())).toBeUndefined();
    expect(calls.map((call) => call.method)).toEqual(["unregister"]);

    const cleanup = await settled(startNativePush(false));
    expect(typeof cleanup).toBe("function");
    expect(calls.at(-1)).toMatchObject({ method: "addListener", options: { eventName: "pushNotificationActionPerformed" } });

    // A member who says no: the permission's answer, at once
    receive = "denied";
    expect(await settled(enableNativePush("Alertes"))).toBe("denied");
  });
});

describe("loading the plugin", () => {
  afterEach(() => {
    vi.doUnmock("@capacitor/push-notifications");
    vi.resetModules();
  });

  it("asks for a chunk that did not load again at the next call (the card's retry)", async () => {
    let attempts = 0;
    vi.resetModules();
    vi.doMock("@capacitor/push-notifications", () => {
      attempts += 1;
      if (attempts === 1) throw new Error("Loading chunk 812 failed.");
      return { PushNotifications: { checkPermissions: async () => ({ receive: "granted" }) } };
    });
    const { nativePushState } = await import("./native-push");
    // vitest wraps the factory's error in its own
    await expect(nativePushState()).rejects.toThrow();
    expect(await settled(nativePushState())).toBe("off");
    expect(attempts).toBe(2);
  });
});
