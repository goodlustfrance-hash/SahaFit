import { describe, expect, it } from "vitest";

import { billingZhCN } from "./billing.zh-CN";
import { billingRu } from "./billing.ru";
import { billingPt } from "./billing.pt";
import { billingFr } from "./billing.fr";
import { billingEs } from "./billing.es";
import { billingEn } from "./billing.en";
import { billingAr } from "./billing.ar";

/** Flattened [key, message] pairs of a nested locale object ("store.renewal_ios", "lock.gps.title"). */
function flatEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => flatEntries(child, prefix ? `${prefix}.${key}` : key));
}

const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();

const ALL = { en: billingEn, fr: billingFr, es: billingEs, pt: billingPt, ru: billingRu, "zh-CN": billingZhCN, ar: billingAr };
const english = new Map(flatEntries(billingEn));

describe.each(Object.entries(ALL).filter(([locale]) => locale !== "en"))("billing namespace in %s", (_, messages) => {
  const entries = flatEntries(messages);

  it("has every key of English and no other", () => {
    expect(entries.map(([key]) => key).sort()).toEqual([...english.keys()].sort());
  });

  it("keeps the placeholders of English and never leaves a message empty", () => {
    for (const [key, text] of entries) {
      expect({ key, placeholders: placeholders(text) }).toEqual({ key, placeholders: placeholders(english.get(key) ?? "") });
      expect({ key, empty: text.trim() === "" }).toEqual({ key, empty: false });
    }
  });
});

describe("billing texts in Portuguese", () => {
  it("never puts a feminine article straight before the store: « a App Store » but « o Google Play »", () => {
    for (const [key, text] of flatEntries(billingPt)) {
      expect({ key, article: /\b(da|na|pela|a) \{store\}/i.test(text) }).toEqual({ key, article: false });
    }
  });
});

describe.each(Object.entries(ALL))("billing texts in %s", (_, messages) => {
  const entries = flatEntries(messages);

  it("never puts the follow-along videos behind Premium (they are free for every member)", () => {
    const premiumTexts = entries.filter(([key]) => key.startsWith("features.premium_") || key.startsWith("lock.") || key === "meta_description");
    for (const [key, text] of premiumTexts) expect({ key, video: /vid|видео|视频|فيديو/i.test(text) }).toEqual({ key, video: false });
    expect(entries.some(([key]) => key.startsWith("lock.videos"))).toBe(false);
  });

  it("names neither Google nor the Android app in the iPhone app's terms of sale and store texts", () => {
    const iosTexts = entries.filter(([entry]) => entry.endsWith("_ios") || entry.startsWith("terms_store.") || entry.startsWith("store."));
    for (const [key, text] of iosTexts) {
      expect({ key, android: /Google|Android|APK/i.test(text) }).toEqual({ key, android: false });
    }
  });

  it("has no Google Play variant left: the Android app pays like the website", () => {
    expect(entries.filter(([key]) => key.endsWith("_android"))).toEqual([]);
    for (const [key, text] of entries.filter(([entry]) => entry.startsWith("terms.") || entry.startsWith("app_"))) {
      expect({ key, googlePlay: /Google Play/.test(text) }).toEqual({ key, googlePlay: false });
    }
  });

  it("names no store and not the website for a subscription bought outside the store app", () => {
    const text = messages.store.managed_elsewhere;
    expect({ text, named: /App Store|Apple|Google|saha-fit|site|web|网站|сайт|موقع/i.test(text) }).toEqual({ text, named: false });
  });

  it("never describes the website's payment in the store app's terms of sale", () => {
    for (const [key, text] of entries.filter(([entry]) => entry.startsWith("terms_store."))) {
      expect({ key, web: /saha-fit\.com|Stripe|Apple Pay|Google Pay/.test(text) }).toEqual({ key, web: false });
    }
  });
});
