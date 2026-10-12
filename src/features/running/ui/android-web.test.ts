import { describe, expect, it } from "vitest";

import { isAndroidWeb, webNoticeKey } from "./android-web";

const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const SAFARI_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

describe("Android website detection", () => {
  it("is the website in an Android browser only, never the store apps nor another system", () => {
    expect(isAndroidWeb(CHROME_ANDROID, false)).toBe(true);
    // The Android app loads the same site (its user agent ends with SahaFitApp/android): its GPS works screen off
    expect(isAndroidWeb(`${CHROME_ANDROID} SahaFitApp/android`, true)).toBe(false);
    // The iPhone app must never mention the Android app, and Safari on iPhone is not Chrome on Android
    expect(isAndroidWeb(`${SAFARI_IPHONE} SahaFitApp/ios`, true)).toBe(false);
    expect(isAndroidWeb(SAFARI_IPHONE, false)).toBe(false);
    expect(isAndroidWeb(DESKTOP, false)).toBe(false);
  });

  it("picks the Android wording of the web notice there, the generic one elsewhere", () => {
    expect(webNoticeKey(true)).toBe("running.web_notice_android");
    expect(webNoticeKey(false)).toBe("running.web_notice");
  });
});
