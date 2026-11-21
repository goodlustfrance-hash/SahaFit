import { describe, expect, it } from "vitest";

import { APP_LEGAL_PATHS, GUEST_HOME_CARDS, GUEST_HOME_LEGAL_PATHS, guestHomeFor, IOS_GUEST_HOME_BUILD } from "./guest-home";

import { GALAXY_STORE_TOKEN } from "@/shared/lib/native/store-app";
import { isMembersOnlyPath } from "@/shared/constants/access";

const SAFARI_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

describe("guest home", () => {
  it("keeps the website's presentation page for a browser and a search engine", () => {
    for (const userAgent of [
      SAFARI_IPHONE,
      CHROME_ANDROID,
      DESKTOP,
      "Googlebot/2.1 (+http://www.google.com/bot.html)",
      "",
      null,
      undefined,
    ]) {
      expect({ userAgent, home: guestHomeFor(userAgent) }).toEqual({ userAgent, home: "discover" });
    }
  });

  it("gives the Android app its own home at once, the Galaxy Store build included", () => {
    expect(guestHomeFor(`${CHROME_ANDROID} SahaFitApp/android`)).toBe("app");
    expect(guestHomeFor(`${CHROME_ANDROID} SahaFitApp/android ${GALAXY_STORE_TOKEN}`)).toBe("app");
  });

  it("gives it to the iPhone app from the build sent to Apple's review only", () => {
    const build = (number: number) => `${SAFARI_IPHONE} SahaFitApp/ios SahaFitBuild/${number}`;
    // The TestFlight builds (1) to (4) carry no build number
    expect(guestHomeFor(`${SAFARI_IPHONE} SahaFitApp/ios`)).toBe("discover");
    expect(guestHomeFor(build(IOS_GUEST_HOME_BUILD - 1))).toBe("discover");
    expect(guestHomeFor(build(IOS_GUEST_HOME_BUILD))).toBe("app");
    expect(guestHomeFor(build(IOS_GUEST_HOME_BUILD + 7))).toBe("app");
  });

  it("only links pages that open without an account", () => {
    for (const locale of ["fr", "zh-CN", "ar"]) {
      for (const { key, path } of GUEST_HOME_CARDS) {
        expect({ key, membersOnly: isMembersOnlyPath(`/${locale}${path}`) }).toEqual({ key, membersOnly: false });
      }
    }
    expect(new Set(GUEST_HOME_CARDS.map((card) => card.path)).size).toBe(GUEST_HOME_CARDS.length);
  });

  it("links no page of another platform", () => {
    const paths = [
      ...GUEST_HOME_CARDS.map((card) => card.path),
      ...Object.values(GUEST_HOME_LEGAL_PATHS),
      ...Object.values(APP_LEGAL_PATHS),
    ];
    for (const path of paths) expect({ path, platform: /android|iphone|abonnement/.test(path) }).toEqual({ path, platform: false });
  });
});
