import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import { AndroidDownloadPage } from "./android-download-page";

import type { AndroidRelease } from "../model/latest-release";

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => createElement("img", { alt, src }),
}));
// Only the Android app renders it (its installed version and the update check)
vi.mock("./installed-app-panel", () => ({ InstalledAppPanel: () => createElement("div", { id: "installed-app-panel" }) }));

const release: AndroidRelease = {
  versionCode: 8,
  versionName: "1.2.0",
  minVersionCode: 1,
  apkUrl: "https://store.public.blob.vercel-storage.com/android/sahafit-1.2.0-8.apk",
  sha256: "a".repeat(64),
  size: 9_600_000,
  certSha256: Array.from({ length: 32 }, () => "AB").join(":"),
  publishedAt: "2026-10-14T06:30:00.000Z",
};

const render = (props: Parameters<typeof AndroidDownloadPage>[0]) => renderToStaticMarkup(createElement(AndroidDownloadPage, props));

describe("the Samsung note (Auto Blocker)", () => {
  it("tells Android visitors and the app where Samsung's setting is, once a version is published", () => {
    for (const visitor of ["android", "android-app"] as const) {
      const html = render({ locale: "fr", release, visitor });
      expect(html).toContain("id=\"samsung\"");
      expect(html).toContain("Paramètres &gt; Sécurité et confidentialité &gt; Bloqueur automatique");
    }
  });

  it("is left out of the website while nothing is published (nothing to install yet)", () => {
    for (const visitor of ["android", "iphone", "desktop"] as const) {
      expect(render({ locale: "fr", release: null, visitor })).not.toContain("id=\"samsung\"");
      expect(render({ locale: "fr", release: null, unavailable: true, visitor })).not.toContain("id=\"samsung\"");
    }
  });

  it("stays in the Android app even when no release can be read (its updates hit the same block)", () => {
    expect(render({ locale: "fr", release: null, visitor: "android-app" })).toContain("id=\"samsung\"");
    expect(render({ locale: "fr", release: null, unavailable: true, visitor: "android-app" })).toContain("id=\"samsung\"");
  });

  it("is shown to iPhone and computer visitors too once a version is published, like the install steps", () => {
    for (const visitor of ["iphone", "desktop"] as const) expect(render({ locale: "fr", release, visitor })).toContain("id=\"samsung\"");
  });

  it("gives Samsung's advice to keep the protection on, in every language", () => {
    const advice: Record<string, RegExp> = {
      fr: /Samsung recommande de le garder activé/,
      en: /Samsung recommends keeping it on/,
      es: /Samsung recomienda mantenerlo activado/,
      pt: /a Samsung recomenda mantê-lo ativado/,
      ru: /Samsung рекомендует держать её включённой/,
      ar: /توصي Samsung بإبقائها مفعّلة/,
      "zh-CN": /三星建议保持开启/,
    };
    for (const [locale, text] of Object.entries(advice)) expect({ locale, advice: text.test(render({ locale, release, visitor: "android" })) }).toEqual({ locale, advice: true });
  });

  it("comes after the install steps and before the settings that keep a run going", () => {
    const html = render({ locale: "en", release, visitor: "android" });
    const install = html.indexOf("id=\"android-install\"");
    const samsung = html.indexOf("id=\"samsung\"");
    const after = html.indexOf("id=\"android-after\"");
    expect(install).toBeGreaterThan(-1);
    expect(samsung).toBeGreaterThan(install);
    expect(after).toBeGreaterThan(samsung);
  });
});
