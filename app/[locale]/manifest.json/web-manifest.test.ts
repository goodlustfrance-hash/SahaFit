import { describe, expect, it } from "vitest";

import { webManifest } from "./web-manifest";

describe("web app manifest", () => {
  it("is one app in every language, with the whole site in its window", () => {
    const fr = webManifest("fr");
    const en = webManifest("en");
    expect(fr.id).toBe("/");
    expect(en.id).toBe(fr.id);
    expect(fr.scope).toBe("/");
    expect(fr.start_url).toBe("/fr");
    expect(en.start_url).toBe("/en");
    for (const url of [fr.start_url, ...fr.shortcuts.map((shortcut) => shortcut.url)]) expect(url.startsWith(fr.scope)).toBe(true);
  });

  it("names the language and its direction", () => {
    expect(webManifest("ar")).toMatchObject({ lang: "ar", dir: "rtl" });
    expect(webManifest("zh-CN")).toMatchObject({ lang: "zh-CN", dir: "ltr" });
  });

  it("has separate 192 and 512 icons for the 'any' and 'maskable' purposes", () => {
    const icons = webManifest("fr").icons;
    for (const purpose of ["any", "maskable"]) {
      expect(icons.filter((icon) => icon.purpose === purpose).map((icon) => icon.sizes)).toEqual(["192x192", "512x512"]);
    }
    expect(icons.some((icon) => icon.purpose.includes(" "))).toBe(false);
  });

  it("opens with the colour of the app's splash and keeps the store listing to this app", () => {
    expect(webManifest("fr")).toMatchObject({ display: "standalone", background_color: "#0f0f10", prefer_related_applications: false });
  });
});
