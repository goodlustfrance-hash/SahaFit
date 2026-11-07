import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import config, { androidAppendUserAgent, androidStoreFromEnv } from "../../../../capacitor.config";
import { androidStoreFromUserAgent, storeAppFromUserAgent } from "./store-app";

/**
 * With ios.includePlugins (or android.includePlugins) set, `cap sync` no longer reads package.json: a Capacitor plugin
 * added later and not listed there would be left out of the app without a word, and a call to it there would fail
 * (UNIMPLEMENTED).
 */

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));

type PackageJson = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  capacitor?: { ios?: unknown; android?: unknown };
};

const readPackage = (path: string) => JSON.parse(readFileSync(`${ROOT}${path}`, "utf8")) as PackageJson;

/** The Capacitor plugins of package.json for a platform, as `cap sync` finds them without an allowlist. */
function pluginsFor(platform: "ios" | "android"): string[] {
  const app = readPackage("package.json");
  return [...Object.keys(app.dependencies ?? {}), ...Object.keys(app.devDependencies ?? {})]
    .filter((name) => readPackage(`node_modules/${name}/package.json`).capacitor?.[platform] !== undefined)
    .sort();
}

describe("Capacitor plugins of the apps", () => {
  it("builds every iOS plugin of package.json into the iPhone app except push", () => {
    expect([...(config.ios?.includePlugins ?? [])].sort()).toEqual(
      pluginsFor("ios").filter((name) => name !== "@capacitor/push-notifications"),
    );
  });

  it("builds every Android plugin of package.json, push included, into the Android app except RevenueCat", () => {
    expect(config.includePlugins).toBeUndefined();
    expect([...(config.android?.includePlugins ?? [])].sort()).toEqual(
      pluginsFor("android").filter((name) => name !== "@revenuecat/purchases-capacitor"),
    );
    expect(config.android?.includePlugins).toContain("@capacitor/push-notifications");
  });
});

const CHROME = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36";

describe("user agent of the Android app", () => {
  it("is unchanged for the APK of the site", () => {
    expect(androidAppendUserAgent({ store: "site", hasFirebase: true })).toBe("SahaFitApp/android SahaFitPush/fcm");
    expect(androidAppendUserAgent({ store: "site", hasFirebase: false })).toBe("SahaFitApp/android");
    expect(androidStoreFromEnv(undefined)).toBe("site");
    expect(androidStoreFromEnv("")).toBe("site");
    expect(androidStoreFromEnv("site")).toBe("site");
  });

  it("marks the Galaxy Store build in a way the server recognises", () => {
    expect(androidStoreFromEnv("galaxy")).toBe("galaxy");
    const ua = `${CHROME} ${androidAppendUserAgent({ store: "galaxy", hasFirebase: true })}`;
    expect(storeAppFromUserAgent(ua)).toBe("android");
    expect(androidStoreFromUserAgent(ua)).toBe("galaxy");
    expect(ua).toContain("SahaFitPush/fcm");
    expect(androidStoreFromUserAgent(`${CHROME} ${androidAppendUserAgent({ store: "site", hasFirebase: true })}`)).toBe("site");
  });

  it("refuses an unknown store and a Galaxy build without push", () => {
    expect(() => androidStoreFromEnv("play")).toThrow();
    expect(() => androidStoreFromEnv("Galaxy")).toThrow();
    expect(() => androidAppendUserAgent({ store: "galaxy", hasFirebase: false })).toThrow();
  });
});
