import { describe, expect, it } from "vitest";
import zhCN from "locales/zh-CN";
import ru from "locales/ru";
import pt from "locales/pt";
import fr from "locales/fr";
import es from "locales/es";
import en from "locales/en";
import ar from "locales/ar";

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe.each(Object.entries({ fr, en, es, pt, ru, "zh-CN": zhCN, ar }))("%s sign-up consent", (_, messages) => {
  it("states the minimum age and links the terms and the privacy policy, each once", () => {
    expect(messages.register_consent).toMatch(/\b18\b/);
    expect(placeholders(messages.register_consent)).toEqual(["privacy", "terms"]);
    expect(messages.register_consent_terms.trim()).not.toBe("");
    expect(messages.register_consent_privacy.trim()).not.toBe("");
  });
});
