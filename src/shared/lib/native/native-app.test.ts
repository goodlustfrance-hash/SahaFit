import { describe, expect, it } from "vitest";

import { storeAppFromUserAgent } from "./store-app";
import { isGalaxyStoreBuild, isNativeApp, nativePlatform } from "./native-app";

describe("store app detection", () => {
  it("reads the app and its platform from the user agent the app appends", () => {
    const chrome = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36";
    expect(storeAppFromUserAgent(`${chrome} SahaFitApp/android`)).toBe("android");
    expect(storeAppFromUserAgent(`${chrome} SahaFitApp/android SahaFitPush/fcm`)).toBe("android");
    expect(storeAppFromUserAgent("Mozilla/5.0 (iPhone) SahaFitApp/ios")).toBe("ios");
    expect(storeAppFromUserAgent(chrome)).toBeNull();
    expect(storeAppFromUserAgent("SahaFitAppX/android")).toBeNull();
    expect(storeAppFromUserAgent(null)).toBeNull();
  });

  it("is never the app outside a native WebView", () => {
    expect(isNativeApp()).toBe(false);
    expect(nativePlatform()).toBeNull();
    expect(isGalaxyStoreBuild("Mozilla/5.0 (Linux; Android 15) SahaFitApp/android SahaFitStore/galaxy")).toBe(false);
  });
});
