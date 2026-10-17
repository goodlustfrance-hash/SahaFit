import { describe, expect, it } from "vitest";

import { iosAppBuildFromUserAgent, iosBuildAtLeast, storeAppFromUserAgent, storeBillingPlatformFromUserAgent } from "./store-app";

const CHROME = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";

describe("store billing platform", () => {
  it("sends only the iPhone app to its store, extra tokens after its name included", () => {
    expect(storeBillingPlatformFromUserAgent(`${SAFARI} SahaFitApp/ios`)).toBe("ios");
    expect(storeBillingPlatformFromUserAgent(`${SAFARI} SahaFitApp/ios SahaFitPush/fcm`)).toBe("ios");
  });

  it("lets the Android app pay like the website: it is installed from saha-fit.com, not from Google Play", () => {
    expect(storeAppFromUserAgent(`${CHROME} SahaFitApp/android`)).toBe("android");
    expect(storeBillingPlatformFromUserAgent(`${CHROME} SahaFitApp/android`)).toBeNull();
    expect(storeBillingPlatformFromUserAgent(`${CHROME} SahaFitApp/android SahaFitPush/fcm`)).toBeNull();
  });

  it("is null for a browser, Safari on iPhone included", () => {
    expect(storeBillingPlatformFromUserAgent(SAFARI)).toBeNull();
    expect(storeBillingPlatformFromUserAgent(CHROME)).toBeNull();
    expect(storeBillingPlatformFromUserAgent("SahaFitAppX/ios")).toBeNull();
    expect(storeBillingPlatformFromUserAgent(null)).toBeNull();
    expect(storeBillingPlatformFromUserAgent(undefined)).toBeNull();
  });
});

describe("iPhone app build", () => {
  it("reads the build number the release workflow puts after the app's name", () => {
    expect(iosAppBuildFromUserAgent(`${SAFARI} SahaFitApp/ios SahaFitBuild/4`)).toBe(4);
    expect(iosAppBuildFromUserAgent(`${SAFARI} SahaFitApp/ios SahaFitBuild/12`)).toBe(12);
    expect(storeBillingPlatformFromUserAgent(`${SAFARI} SahaFitApp/ios SahaFitBuild/4`)).toBe("ios");
  });

  it("has no number for an older iPhone build, the Android app or a browser", () => {
    expect(iosAppBuildFromUserAgent(`${SAFARI} SahaFitApp/ios`)).toBeNull();
    expect(iosAppBuildFromUserAgent(`${CHROME} SahaFitApp/android SahaFitBuild/9`)).toBeNull();
    expect(iosAppBuildFromUserAgent(`${SAFARI} SahaFitBuild/9`)).toBeNull();
    expect(iosAppBuildFromUserAgent(null)).toBeNull();
  });

  it("shows a new feature everywhere except in iPhone builds older than the reviewed one", () => {
    expect(iosBuildAtLeast(`${SAFARI} SahaFitApp/ios SahaFitBuild/7`, 7)).toBe(true);
    expect(iosBuildAtLeast(`${SAFARI} SahaFitApp/ios SahaFitBuild/6`, 7)).toBe(false);
    expect(iosBuildAtLeast(`${SAFARI} SahaFitApp/ios`, 7)).toBe(false);
    expect(iosBuildAtLeast(`${CHROME} SahaFitApp/android`, 7)).toBe(true);
    expect(iosBuildAtLeast(SAFARI, 7)).toBe(true);
    expect(iosBuildAtLeast(undefined, 7)).toBe(true);
  });
});
