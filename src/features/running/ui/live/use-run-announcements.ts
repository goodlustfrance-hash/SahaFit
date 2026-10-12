"use client";

import { useEffect } from "react";
import { useCurrentLocale, useI18n } from "locales/client";

import { getRunTracker } from "../../service/run-tracker";
import { setInterruptionNoticeTexts } from "../../service/interruption-notice";
import { createAnnouncementFormatter } from "./announcement-texts";
import { runningHref } from "../running-paths";

/**
 * Gives the tracker the localized texts: the spoken announcements and the system notification of a web run whose page
 * is hidden. Mounted by the live screen and by the global mini bar, so that both keep their words when the runner
 * navigates to another page during the run.
 */
export function useRunAnnouncements(): void {
  const t = useI18n();
  const locale = useCurrentLocale();
  useEffect(() => {
    const tracker = getRunTracker();
    const repeats = () => tracker.getSnapshot().config?.intervals?.repeats ?? null;
    tracker.setAnnouncementFormatter(createAnnouncementFormatter(t, locale, repeats));
    setInterruptionNoticeTexts({
      title: t("running.interruption.notification_title"),
      body: t("running.interruption.notification_body"),
      url: runningHref(locale),
    });
  }, [t, locale]);
}
