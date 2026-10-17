import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import config from "../../../../capacitor.config";

/**
 * With ios.includePlugins set, `cap sync ios` no longer reads package.json: a Capacitor plugin added later and not
 * listed there would be left out of the iPhone build without a word, and a call to it there would fail (UNIMPLEMENTED).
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

  it("keeps every plugin, push included, in the Android app", () => {
    expect(config.includePlugins).toBeUndefined();
    expect(config.android?.includePlugins).toBeUndefined();
    expect(pluginsFor("android")).toContain("@capacitor/push-notifications");
  });
});
