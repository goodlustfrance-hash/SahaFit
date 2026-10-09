import {
  ANNOUNCEMENT_TRANSLATION_SYSTEM_PROMPT,
  announcementTranslationSchema,
  announcementTranslationUserText,
  normalizeAnnouncementTranslation,
} from "../model/announcement-translation";

import type { AnnouncementText, TranslatedLocale } from "../model/announcement";

import { generateJson } from "@/features/ai-providers/server/structured.server";
import { AiProviderError, describeFailure } from "@/features/ai-providers/model/ai-provider-error";

/** Per key; a key that fails moves to the next one (Admin → Fournisseurs IA) */
const TIMEOUT_MS = 40_000;
/** For the whole chain: the admin page's actions run within 60 s */
const CHAIN_MS = 50_000;

/** A failed translation, explained for the admin in French (no key, key refused, AI busy...) */
export class AnnouncementTranslationError extends Error {}

/**
 * The six translations of a French announcement, from the first AI key that gives a valid answer. Languages the model
 * left empty are missing from the result (the admin translates them or publishes without them: French is shown).
 */
export async function translateAnnouncement(fr: AnnouncementText): Promise<Partial<Record<TranslatedLocale, AnnouncementText>>> {
  try {
    const { data } = await generateJson({
      purpose: "announcement translation",
      system: ANNOUNCEMENT_TRANSLATION_SYSTEM_PROMPT,
      text: announcementTranslationUserText(fr),
      schema: announcementTranslationSchema,
      maxTokens: 8000,
      timeoutMs: TIMEOUT_MS,
      deadline: Date.now() + CHAIN_MS,
    });
    const translations = normalizeAnnouncementTranslation(data);
    if (Object.keys(translations).length === 0)
      throw new AnnouncementTranslationError("L'IA n'a rendu aucune traduction utilisable. Réessaie.");
    return translations;
  } catch (error) {
    if (error instanceof AnnouncementTranslationError) throw error;
    if (error instanceof AiProviderError) {
      if (error.reason === "auth" && /No AI key configured/.test(error.message)) {
        throw new AnnouncementTranslationError("Aucune clé IA configurée : ajoutes-en une dans Admin → Fournisseurs IA.");
      }
      throw new AnnouncementTranslationError(`Traduction impossible. ${describeFailure(error)}`);
    }
    console.error("[announcements] translation failed", error instanceof Error ? error.message : error);
    throw new AnnouncementTranslationError("Traduction impossible pour le moment. Réessaie dans un instant.");
  }
}
