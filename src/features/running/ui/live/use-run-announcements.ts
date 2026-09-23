"use client";

import { useEffect } from "react";
import { useCurrentLocale, useI18n } from "locales/client";

import { getRunTracker } from "../../service/run-tracker";
import { createAnnouncementFormatter } from "./announcement-texts";

/**
 * Gives the tracker the localized texts. Mounted by the live screen and by the global mini bar, so that announcements
 * keep their words when the runner navigates to another page during the run.
 */
export function useRunAnnouncements(): void {
  const t = useI18n();
  const locale = useCurrentLocale();
  useEffect(() => {
    const tracker = getRunTracker();
    const repeats = () => tracker.getSnapshot().config?.intervals?.repeats ?? null;
    tracker.setAnnouncementFormatter(createAnnouncementFormatter(t, locale, repeats));
  }, [t, locale]);
}
