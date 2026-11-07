import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import { AppVersionEntry } from "./app-version-entry";
import { AndroidAppVersionEntry } from "./android-app-version-entry";

import type { NativePlatform } from "@/shared/lib/native/store-app";

const app = vi.hoisted(() => ({ platform: null as NativePlatform | null, galaxyStore: false }));

vi.mock("locales/client", () => ({ useCurrentLocale: () => "fr" }));
// The plugins are never reached: the installed version is read in an effect, which a server render does not run
vi.mock("./update-check.local", () => ({ installedAppVersion: vi.fn() }));
// AndroidAppVersionEntry's chunk stands as a marker carrying the props it is given
vi.mock("next/dynamic", () => ({
  default: () => (props: Record<string, unknown>) => createElement("div", { id: "app-version-entry", "data-props": JSON.stringify(props) }),
}));
vi.mock("@/shared/lib/native/use-native-app", () => ({
  useNativePlatform: () => app.platform,
  useIsGalaxyStoreBuild: () => app.galaxyStore,
}));

describe("the app's version row on the profile", () => {
  it("leads the site's Android app to its update check on saha-fit.com/android", () => {
    const html = renderToStaticMarkup(createElement(AppVersionEntry));
    expect(html).toContain("href=\"/fr/android\"");
    expect(html).toContain("Version de l&#x27;app");
    expect(html).toContain("Vérifier les mises à jour");
  });

  it("shows the Galaxy Store build its version alone: no link to the APK's page, no update check (Samsung rules 1.1.8, 3.2.2)", () => {
    const html = renderToStaticMarkup(createElement(AppVersionEntry, { updateCheck: false }));
    expect(html).toContain("Version de l&#x27;app");
    expect(html).not.toContain("<a");
    expect(html).not.toContain("href=");
    expect(html).not.toContain("/android");
    expect(html).not.toContain("Vérifier les mises à jour");
  });
});

describe("where the version row is loaded", () => {
  beforeEach(() => {
    app.platform = null;
    app.galaxyStore = false;
  });

  const render = () => renderToStaticMarkup(createElement(AndroidAppVersionEntry));

  it("with the update check in the Android app installed from saha-fit.com", () => {
    app.platform = "android";
    expect(render()).toContain("data-props=\"{&quot;updateCheck&quot;:true}\"");
  });

  it("without it in the Galaxy Store build", () => {
    app.platform = "android";
    app.galaxyStore = true;
    expect(render()).toContain("data-props=\"{&quot;updateCheck&quot;:false}\"");
  });

  it("nowhere on the website nor in the iPhone app", () => {
    for (const platform of [null, "ios"] as const) {
      app.platform = platform;
      expect(render()).toBe("");
    }
  });
});
