"use client";

import { useEffect } from "react";
import { useCurrentLocale, useI18n } from "locales/client";

import { getHiitController } from "../../service/hiit-controller";
import { createHiitCueFormatter } from "./cue-texts";

/**
 * Gives the controller the spoken texts in the page language. Mounted by the live screen and by the app-wide mini bar,
 * so the voice keeps its words while the user is on another page during a session. Never cleared on unmount: the
 * formatter only holds the dictionary, and a session that goes on after the live screen closed must keep speaking.
 */
export function useHiitCueFormatter(): void {
  const t = useI18n();
  const locale = useCurrentLocale();
  useEffect(() => {
    getHiitController().setCueFormatter(createHiitCueFormatter(t, locale));
  }, [t, locale]);
}
