import { describe, expect, it } from "vitest";

import { heartRateZhCn } from "../i18n/heart-rate.zh-CN";
import { heartRateRu } from "../i18n/heart-rate.ru";
import { heartRatePt } from "../i18n/heart-rate.pt";
import { heartRateFr } from "../i18n/heart-rate.fr";
import { heartRateEs } from "../i18n/heart-rate.es";
import { heartRateEn } from "../i18n/heart-rate.en";
import { heartRateAr } from "../i18n/heart-rate.ar";
import { cameraErrorKey, torchOffKey } from "./pulse-texts";

import type { PulseCameraErrorCode } from "../lib/pulse-camera";

const LOCALES = {
  en: heartRateEn,
  fr: heartRateFr,
  es: heartRateEs,
  pt: heartRatePt,
  ru: heartRateRu,
  "zh-CN": heartRateZhCn,
  ar: heartRateAr,
};
const CODES: PulseCameraErrorCode[] = ["insecure", "unsupported", "denied", "no_camera", "busy", "generic"];

const english = (key: string) =>
  key
    .split(".")
    .slice(1)
    .reduce<unknown>((node, part) => (node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined), heartRateEn);

describe("pulse texts in a browser and in the store app", () => {
  it("keeps the website's messages in a browser", () => {
    for (const code of CODES) expect(cameraErrorKey(code, null)).toBe(`heart_rate.error.${code}`);
    expect(torchOffKey(null)).toBe("heart_rate.torch_off");
  });

  it("sends a refused camera to the settings of the phone the app runs on", () => {
    expect(cameraErrorKey("denied", "ios")).toBe("heart_rate.app.denied_ios");
    expect(cameraErrorKey("denied", "android")).toBe("heart_rate.app.denied_android");
    expect(heartRateEn.app.denied_ios).toContain("iPhone");
    expect(heartRateEn.app.denied_android).not.toContain("iPhone");
  });

  it("names SahaFit instead of the browser for the flash and the camera", () => {
    expect(torchOffKey("ios")).toBe("heart_rate.app.torch_off");
    expect(cameraErrorKey("unsupported", "android")).toBe("heart_rate.app.unsupported");
    // Not about the browser: the same message everywhere
    expect(cameraErrorKey("busy", "ios")).toBe("heart_rate.error.busy");
    for (const platform of ["ios", "android"] as const) {
      for (const code of CODES) expect({ code, type: typeof english(cameraErrorKey(code, platform)) }).toEqual({ code, type: "string" });
    }
  });

  it("never speaks of a browser, a site or Safari in the app, in any language", () => {
    const browser = /browser|navigateur|navegador|браузер|浏览器|متصفح|safari|chrome|site/i;
    for (const [locale, namespace] of Object.entries(LOCALES)) {
      for (const [key, text] of Object.entries(namespace.app)) {
        expect({ locale, key, browser: browser.test(text) }).toEqual({ locale, key, browser: false });
      }
    }
  });
});
