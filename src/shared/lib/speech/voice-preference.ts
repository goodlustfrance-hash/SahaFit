import { baseLanguage } from "./voice-ranking";

/**
 * The voice chosen on this device, one per language (a French and an English voice can both be remembered). Only the
 * voiceURI is stored, under "sahafit.speech.voice.v1.<language>": a device setting, not account data. Every storage
 * access is guarded: a private window, blocked site data or a full quota simply means "no saved voice".
 */

export interface VoiceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY_PREFIX = "sahafit.speech.voice.v1.";
/** A voiceURI longer than this is not one the app wrote. */
const MAX_URI_LENGTH = 512;

export const voiceStorageKey = (language: string) => `${KEY_PREFIX}${baseLanguage(language) || "default"}`;

/** window.localStorage, or null on the server or when the browser refuses it (reading the property itself can throw). */
export function browserVoiceStorage(): VoiceStorage | null {
  try {
    return typeof window === "undefined" ? null : (window.localStorage ?? null);
  } catch {
    return null;
  }
}

export function readSavedVoiceURI(language: string, storage: VoiceStorage | null = browserVoiceStorage()): string | null {
  if (!storage) return null;
  try {
    const value = storage.getItem(voiceStorageKey(language));
    return value && value.length <= MAX_URI_LENGTH ? value : null;
  } catch {
    return null;
  }
}

/** Saves the choice (null forgets it). false when the browser refused the write: the choice then lasts for the page only. */
export function saveVoiceURI(language: string, voiceURI: string | null, storage: VoiceStorage | null = browserVoiceStorage()): boolean {
  if (!storage || (voiceURI && voiceURI.length > MAX_URI_LENGTH)) return false;
  try {
    if (voiceURI) storage.setItem(voiceStorageKey(language), voiceURI);
    else storage.removeItem(voiceStorageKey(language));
    return true;
  } catch {
    return false;
  }
}
