import { describe, expect, it } from "vitest";

import { rankVoices } from "./voice-ranking";
import { voiceLabel, voiceLabels } from "./voice-label";
import {
  ANDROID_CHROME_VOICES,
  ANDROID_ENGINE_VOICES,
  IOS_VOICES_DOWNLOADED,
  WINDOWS_CHROME_VOICES,
  WINDOWS_EDGE_VOICES,
} from "./test-utils/voice-lists";

const FR = { language: "fr-FR", locale: "fr", premium: "Premium", enhanced: "Améliorée" };

describe("voice labels", () => {
  it("names the iOS voices with their quality and their region when it is not the page's", () => {
    expect(voiceLabels(rankVoices(IOS_VOICES_DOWNLOADED, "fr-FR"), FR)).toEqual([
      "Audrey (Améliorée)",
      "Thomas (Améliorée)",
      "Thomas",
      "Amélie (Premium) – Canada",
      "Amélie – Canada",
    ]);
  });

  it("shortens the Microsoft names and keeps their region", () => {
    const labels = voiceLabels(rankVoices(WINDOWS_EDGE_VOICES, "fr-FR"), FR);
    expect(labels).toEqual([
      "Denise (Natural)",
      "Henri (Natural)",
      "Hortense",
      "Julie",
      "Paul",
      "Sylvie (Natural) – Canada",
      "Charline (Natural) – Belgique",
    ]);
  });

  it("keeps a Google name, which already says its region", () => {
    const english = { language: "en-US", locale: "en", premium: "Premium", enhanced: "Enhanced" };
    expect(voiceLabels(rankVoices(WINDOWS_CHROME_VOICES, "en-US"), english)).toEqual([
      "Google US English",
      "David",
      "Google UK English Female",
    ]);
  });

  it("never shows an engine id: a language name instead, numbered when two read the same", () => {
    expect(voiceLabels(rankVoices(ANDROID_ENGINE_VOICES, "fr-FR"), FR)).toEqual([
      "Français (France) 1",
      "Français (France) 2",
      "Français (Canada)",
    ]);
    expect(voiceLabel({ name: "", lang: "ar", voiceURI: "x", localService: true }, { ...FR, language: "ar-SA", locale: "ar" })).toBe(
      "العربية",
    );
  });

  it("does not repeat a quality the name already gives", () => {
    expect(
      voiceLabel({ name: "Thomas (Enhanced)", lang: "fr-FR", voiceURI: "com.apple.voice.enhanced.fr-FR.Thomas", localService: true }, FR),
    ).toBe("Thomas (Enhanced)");
  });

  it("does not repeat a quality the name gives in the phone's language, not the page's", () => {
    const enhanced = (name: string, lang: string) => ({ name, lang, voiceURI: `com.apple.voice.enhanced.${lang}.X`, localService: true });
    expect(voiceLabel(enhanced("Thomas (amélioré)", "fr-FR"), FR)).toBe("Thomas (amélioré)");
    // An iPhone set to Spanish, on the French page
    expect(voiceLabel(enhanced("Audrey (mejorada)", "fr-FR"), FR)).toBe("Audrey (mejorada)");
    expect(voiceLabel(enhanced("Милена (улучшенный)", "ru-RU"), { ...FR, language: "ru-RU", locale: "ru", enhanced: "Улучшенный" })).toBe(
      "Милена (улучшенный)",
    );
  });

  it("names the Android Chrome voices like the engine ones, capitalised in the page language", () => {
    expect(voiceLabels(rankVoices(ANDROID_CHROME_VOICES, "fr-FR"), FR)).toEqual(["Français (France)", "Français (Canada)"]);
    const portuguese = { language: "pt-PT", locale: "pt", premium: "Premium", enhanced: "Melhorada" };
    expect(voiceLabels(rankVoices(ANDROID_CHROME_VOICES, "pt-PT"), portuguese)).toEqual(["Português (Portugal)", "Português (Brasil)"]);
  });
});
