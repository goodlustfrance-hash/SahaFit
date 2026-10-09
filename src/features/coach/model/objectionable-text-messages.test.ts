import { describe, expect, it } from "vitest";
import { locales } from "locales/types";

import {
  OBJECTIONABLE_MESSAGES,
  OBJECTIONABLE_NAME,
  OBJECTIONABLE_TEXT,
  OBJECTIONABLE_TEXT_REJECTION,
  isObjectionableTextRejection,
  objectionableCodeOf,
  objectionableMessage,
  rejectionMessage,
} from "./objectionable-text-messages";

describe("the word filter's messages", () => {
  it("exist in the 7 languages, really translated, without em dash", () => {
    for (const [code, messages] of Object.entries(OBJECTIONABLE_MESSAGES)) {
      expect(Object.keys(messages).sort()).toEqual([...locales].sort());
      for (const [locale, text] of Object.entries(messages)) {
        expect({ code, locale, empty: text.trim() === "" }).toEqual({ code, locale, empty: false });
        expect({ code, locale, emDash: text.includes("—") }).toEqual({ code, locale, emDash: false });
        if (locale !== "en") expect({ code, locale, copied: text === messages.en }).toEqual({ code, locale, copied: false });
      }
    }
  });

  it("say « tu » in French and address the member formally in Portuguese, like the rest of the app", () => {
    for (const messages of Object.values(OBJECTIONABLE_MESSAGES)) {
      expect(messages.fr).not.toMatch(/\b(vous|votre|vos)\b/i);
      expect(messages.pt).not.toMatch(/\b(tu|teu|tua)\b|\w-te\b/i);
    }
  });

  it("give the contact address for a name, and fall back to French for a language the app does not have", () => {
    expect(objectionableMessage(OBJECTIONABLE_NAME, "en")).toContain("contact@saha-fit.com");
    expect(objectionableMessage(OBJECTIONABLE_NAME, "en")).not.toContain("{email}");
    expect(objectionableMessage(OBJECTIONABLE_TEXT, "de")).toBe(OBJECTIONABLE_MESSAGES.OBJECTIONABLE_TEXT.fr);
    expect(objectionableMessage(OBJECTIONABLE_TEXT, "zh-CN")).toBe(OBJECTIONABLE_MESSAGES.OBJECTIONABLE_TEXT["zh-CN"]);
  });

  it("recognise a refusal returned by a program editing function, and nothing else", () => {
    expect(isObjectionableTextRejection(OBJECTIONABLE_TEXT_REJECTION)).toBe(true);
    expect(isObjectionableTextRejection({ id: "w1", title: "Semaine 1" })).toBe(false);
    expect(isObjectionableTextRejection(null)).toBe(false);
    expect(isObjectionableTextRejection(undefined)).toBe(false);
    expect(rejectionMessage(OBJECTIONABLE_TEXT_REJECTION, "es")).toBe(OBJECTIONABLE_MESSAGES.OBJECTIONABLE_TEXT.es);
    expect(rejectionMessage({ id: "w1" }, "es")).toBeNull();
  });

  it("recognise the refusals among a safe action's server errors", () => {
    expect(objectionableCodeOf(OBJECTIONABLE_TEXT)).toBe(OBJECTIONABLE_TEXT);
    expect(objectionableCodeOf(OBJECTIONABLE_NAME)).toBe(OBJECTIONABLE_NAME);
    expect(objectionableCodeOf("TOO_MANY_PROGRAMS")).toBeNull();
    expect(objectionableCodeOf(undefined)).toBeNull();
  });
});
