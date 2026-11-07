import { describe, expect, it } from "vitest";

import { downloadPageVisitor, isHomeBoundVisitor } from "./visitor";

import { paths } from "@/shared/constants/paths";
import { isMembersOnlyPath } from "@/shared/constants/access";

const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36";
const SAFARI_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36";

describe("visitor of the Android download page", () => {
  it("tells the apps from the browsers by the app's user agent", () => {
    expect(downloadPageVisitor(`${CHROME_ANDROID} SahaFitApp/android`)).toBe("android-app");
    expect(downloadPageVisitor(`${CHROME_ANDROID} SahaFitApp/android SahaFitPush/fcm`)).toBe("android-app");
    expect(downloadPageVisitor(`${SAFARI_IPHONE} SahaFitApp/ios`)).toBe("ios-app");
  });

  it("tells the Galaxy Store build apart, wherever its token stands, and only in the Android app", () => {
    expect(downloadPageVisitor(`${CHROME_ANDROID} SahaFitApp/android SahaFitStore/galaxy SahaFitPush/fcm`)).toBe("galaxy-app");
    expect(downloadPageVisitor(`${CHROME_ANDROID} SahaFitApp/android SahaFitStore/galaxy`)).toBe("galaxy-app");
    expect(downloadPageVisitor(`${CHROME_ANDROID} SahaFitStore/galaxy SahaFitApp/android`)).toBe("galaxy-app");
    // Another token that only starts the same is the site's APK
    expect(downloadPageVisitor(`${CHROME_ANDROID} SahaFitApp/android SahaFitStore/galaxyX`)).toBe("android-app");
    // The token alone is no app: the iPhone app stays the iPhone app, a browser stays a browser
    expect(downloadPageVisitor(`${SAFARI_IPHONE} SahaFitApp/ios SahaFitStore/galaxy`)).toBe("ios-app");
    expect(downloadPageVisitor(`${CHROME_ANDROID} SahaFitStore/galaxy`)).toBe("android");
  });

  it("sends home only the apps that must not see the download (the iPhone app, the Galaxy Store build)", () => {
    const visitors = ["android-app", "galaxy-app", "ios-app", "iphone", "android", "desktop"] as const;
    expect(visitors.filter(isHomeBoundVisitor)).toEqual(["galaxy-app", "ios-app"]);
  });

  it("tells an Android phone, an iPhone and a computer apart", () => {
    expect(downloadPageVisitor(CHROME_ANDROID)).toBe("android");
    expect(downloadPageVisitor(SAFARI_IPHONE)).toBe("iphone");
    expect(downloadPageVisitor("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) Safari/604.1")).toBe("iphone");
    expect(downloadPageVisitor(DESKTOP)).toBe("desktop");
    expect(downloadPageVisitor(null)).toBe("desktop");
  });

  it("is open without an account, in every language", () => {
    expect(paths.androidApp).toBe("/android");
    for (const path of ["/android", "/fr/android", "/ar/android", "/zh-CN/android"]) {
      expect({ path, membersOnly: isMembersOnlyPath(path) }).toEqual({ path, membersOnly: false });
    }
  });
});
