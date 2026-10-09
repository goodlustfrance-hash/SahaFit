"use client";

import { useEffect } from "react";
import { useCurrentLocale } from "locales/client";

import { hiitHref } from "../hiit-paths";

import { useSession } from "@/features/auth/lib/auth-client";

/** Asked this long after the page load: the page's own files come first. */
const PREPARE_DELAY_MS = 8000;

/**
 * Makes the HIIT / Tabata timer of the member's language ready offline before its first visit (public/sw.js,
 * "prepare-offline": the worker fetches the page only when its kept copy is missing or older than 12 hours, with the
 * build files it needs). Members only, online, never with the data saver on: the timer is open to visitors too, but
 * their copy is only kept once they open it (useOfflineShell), not fetched on every first visit to the site. Mounted
 * once in the root layout; renders nothing.
 */
export function HiitOfflinePreparer() {
  const locale = useCurrentLocale();
  const { data } = useSession();
  const userId = data?.user?.id ?? null;

  useEffect(() => {
    if (!userId || !("serviceWorker" in navigator)) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (navigator.onLine === false) return;
      navigator.serviceWorker.ready
        .then((registration) => {
          if (!cancelled) registration.active?.postMessage({ type: "prepare-offline", path: hiitHref(locale) });
        })
        .catch(() => undefined);
    }, PREPARE_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [userId, locale]);

  return null;
}
