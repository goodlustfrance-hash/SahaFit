import { describe, expect, it } from "vitest";

import { runningZhCn } from "../i18n/running.zh-CN";
import { runningRu } from "../i18n/running.ru";
import { runningPt } from "../i18n/running.pt";
import { runningFr } from "../i18n/running.fr";
import { runningEs } from "../i18n/running.es";
import { runningEn } from "../i18n/running.en";
import { runningAr } from "../i18n/running.ar";
import { locationDeniedHelpKey, runningTextKey } from "./app-texts";

const LOCALES = { en: runningEn, fr: runningFr, es: runningEs, pt: runningPt, ru: runningRu, "zh-CN": runningZhCn, ar: runningAr };

/** "running.app.permission_next" → the message of that key in a running namespace. */
function message(namespace: unknown, key: string): unknown {
  return key
    .split(".")
    .slice(1)
    .reduce<unknown>((node, part) => (node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined), namespace);
}

describe("store app texts of the running module", () => {
  it("keeps the website's text in a browser and swaps it in the app", () => {
    expect(runningTextKey("running.setup.permission_next", null)).toBe("running.setup.permission_next");
    expect(runningTextKey("running.setup.permission_next", "ios")).toBe("running.app.permission_next");
    expect(runningTextKey("running.live.screen_unsupported", "android")).toBe("running.app.screen_unsupported");
  });

  it("points to the settings of the phone the app runs on", () => {
    expect(locationDeniedHelpKey(null)).toBe("running.permissions.location_denied_help");
    expect(locationDeniedHelpKey("ios")).toBe("running.app.location_denied_help_ios");
    expect(locationDeniedHelpKey("android")).toBe("running.app.location_denied_help_android");
    expect(runningEn.app.location_denied_help_ios).toContain("iPhone");
    expect(runningEn.app.location_denied_help_android).not.toContain("iPhone");
  });

  it("never speaks of a browser or Safari in the app, in any language", () => {
    const browser = /browser|navigateur|navegador|браузер|浏览器|متصفح|safari|web/i;
    for (const [locale, namespace] of Object.entries(LOCALES)) {
      for (const [key, text] of Object.entries(namespace.app)) {
        expect({ locale, key, browser: browser.test(text) }).toEqual({ locale, key, browser: false });
      }
    }
  });

  it("swaps only to keys that exist", () => {
    const keys = [
      ...(["running.setup.permission_next", "running.permissions.location_explain", "running.settings.keep_screen_on_hint"] as const).map(
        (key) => runningTextKey(key, "ios"),
      ),
      ...(["running.live.screen_waiting", "running.live.screen_denied", "running.live.screen_unsupported"] as const).map((key) =>
        runningTextKey(key, "android"),
      ),
      locationDeniedHelpKey("ios"),
      locationDeniedHelpKey("android"),
    ];
    for (const key of keys) expect({ key, type: typeof message(runningEn, key) }).toEqual({ key, type: "string" });
  });
});
