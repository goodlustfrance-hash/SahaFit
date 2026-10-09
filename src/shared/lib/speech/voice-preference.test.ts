import { afterEach, describe, expect, it, vi } from "vitest";

import { browserVoiceStorage, readSavedVoiceURI, saveVoiceURI, voiceStorageKey } from "./voice-preference";
import { createBrokenStorage, createMemoryStorage } from "./test-utils/fake-speech";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("voice preference", () => {
  it("keeps one choice per language under a versioned key", () => {
    const storage = createMemoryStorage();
    expect(saveVoiceURI("fr-FR", "com.apple.voice.enhanced.fr-FR.Audrey", storage)).toBe(true);
    expect(saveVoiceURI("en-US", "com.apple.voice.premium.en-US.Ava", storage)).toBe(true);
    expect(voiceStorageKey("fr-FR")).toBe("sahafit.speech.voice.v1.fr");
    expect(readSavedVoiceURI("fr-FR", storage)).toBe("com.apple.voice.enhanced.fr-FR.Audrey");
    // Same language, another region: same choice
    expect(readSavedVoiceURI("fr_CA", storage)).toBe("com.apple.voice.enhanced.fr-FR.Audrey");
    expect(readSavedVoiceURI("en-US", storage)).toBe("com.apple.voice.premium.en-US.Ava");
    expect(readSavedVoiceURI("es-ES", storage)).toBeNull();
  });

  it("forgets a choice with null", () => {
    const storage = createMemoryStorage({ "sahafit.speech.voice.v1.fr": "Thomas" });
    expect(saveVoiceURI("fr-FR", null, storage)).toBe(true);
    expect(readSavedVoiceURI("fr-FR", storage)).toBeNull();
  });

  it("never throws when the storage refuses reads or writes", () => {
    const storage = createBrokenStorage();
    expect(readSavedVoiceURI("fr-FR", storage)).toBeNull();
    expect(saveVoiceURI("fr-FR", "Thomas", storage)).toBe(false);
    expect(saveVoiceURI("fr-FR", null, storage)).toBe(false);
    expect(readSavedVoiceURI("fr-FR", null)).toBeNull();
    expect(saveVoiceURI("fr-FR", "Thomas", null)).toBe(false);
  });

  it("ignores a value the app could not have written", () => {
    const storage = createMemoryStorage({ "sahafit.speech.voice.v1.fr": "x".repeat(600) });
    expect(readSavedVoiceURI("fr-FR", storage)).toBeNull();
    expect(saveVoiceURI("fr-FR", "y".repeat(600), storage)).toBe(false);
  });

  it("finds no storage on the server or when reading localStorage itself throws", () => {
    expect(browserVoiceStorage()).toBeNull();
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
    });
    expect(browserVoiceStorage()).toBeNull();
    expect(readSavedVoiceURI("fr-FR")).toBeNull();
    expect(saveVoiceURI("fr-FR", "Thomas")).toBe(false);
  });
});
