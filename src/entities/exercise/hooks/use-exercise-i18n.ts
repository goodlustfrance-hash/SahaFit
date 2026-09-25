"use client";

import { useCallback, useEffect, useState } from "react";
import { useCurrentLocale } from "locales/client";

import { exerciseName, isTranslatedExerciseLocale } from "../lib/exercise-i18n";

import type { ExerciseNames, NamedExercise, TranslatedExerciseLocale } from "../lib/exercise-i18n";

/** One chunk per language, downloaded only by the users of that language. */
const NAMES: Record<TranslatedExerciseLocale, () => Promise<{ default: ExerciseNames }>> = {
  es: () => import("../../../../data/exercise-i18n/names/es.json"),
  pt: () => import("../../../../data/exercise-i18n/names/pt.json"),
  ru: () => import("../../../../data/exercise-i18n/names/ru.json"),
  "zh-CN": () => import("../../../../data/exercise-i18n/names/zh-CN.json"),
  ar: () => import("../../../../data/exercise-i18n/names/ar.json"),
};

const loadedNames = new Map<TranslatedExerciseLocale, ExerciseNames>();
const pendingNames = new Map<TranslatedExerciseLocale, Promise<ExerciseNames>>();

function loadNames(locale: TranslatedExerciseLocale): Promise<ExerciseNames> {
  let pending = pendingNames.get(locale);
  if (!pending) {
    pending = NAMES[locale]().then((module) => {
      loadedNames.set(locale, module.default);
      return module.default;
    });
    // A failed download (offline) is tried again next time
    pending.catch(() => pendingNames.delete(locale));
    pendingNames.set(locale, pending);
  }
  return pending;
}

/**
 * Returns a function giving an exercise's name in the user's language. In Spanish, Portuguese, Russian, Chinese and
 * Arabic, the names load after the first render: the English name shows until then (and for an untranslated exercise).
 */
export function useExerciseName(): (exercise: NamedExercise) => string {
  const locale = useCurrentLocale();
  const [names, setNames] = useState<ExerciseNames | null>(() =>
    isTranslatedExerciseLocale(locale) ? (loadedNames.get(locale) ?? null) : null,
  );

  useEffect(() => {
    if (!isTranslatedExerciseLocale(locale)) {
      setNames(null);
      return;
    }
    let active = true;
    loadNames(locale)
      .then((loaded) => {
        if (active) setNames(loaded);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [locale]);

  return useCallback((exercise: NamedExercise) => exerciseName(exercise, locale, names), [locale, names]);
}

const instructionsCache = new Map<string, Promise<string[] | null>>();

function fetchInstructions(locale: TranslatedExerciseLocale, englishName: string): Promise<string[] | null> {
  const key = `${locale}\n${englishName}`;
  let pending = instructionsCache.get(key);
  if (!pending) {
    const query = new URLSearchParams({ locale, name: englishName });
    pending = fetch(`/api/exercises/instructions?${query}`)
      .then((response) => (response.ok ? response.json() : { steps: null }))
      .then((body: { steps?: unknown }) =>
        Array.isArray(body.steps) && body.steps.every((step) => typeof step === "string") ? (body.steps as string[]) : null,
      );
    pending.catch(() => instructionsCache.delete(key));
    instructionsCache.set(key, pending);
  }
  return pending;
}

export type ExerciseInstructionsState =
  /** French or English: the description stored in the database is used. */
  | { status: "none" }
  | { status: "loading" }
  | { status: "ready"; steps: string[] }
  /** No translation (or the request failed): show the English description. */
  | { status: "missing" };

/** Translated instruction steps of an exercise, fetched when `enabled` (e.g. when its sheet is open). */
export function useExerciseInstructions(englishName: string | null | undefined, enabled = true): ExerciseInstructionsState {
  const locale = useCurrentLocale();
  const translated = isTranslatedExerciseLocale(locale) && !!englishName;
  const [state, setState] = useState<ExerciseInstructionsState>(translated ? { status: "loading" } : { status: "none" });

  useEffect(() => {
    if (!isTranslatedExerciseLocale(locale) || !englishName) {
      setState({ status: "none" });
      return;
    }
    if (!enabled) return;
    let active = true;
    setState({ status: "loading" });
    fetchInstructions(locale, englishName)
      .then((steps) => {
        if (active) setState(steps ? { status: "ready", steps } : { status: "missing" });
      })
      .catch(() => {
        if (active) setState({ status: "missing" });
      });
    return () => {
      active = false;
    };
  }, [locale, englishName, enabled]);

  return state;
}
