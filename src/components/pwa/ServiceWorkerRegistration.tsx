"use client";

import { useEffect } from "react";

/**
 * Registers the service worker (public/sw.js) and checks for a new version at each page load. A new version takes
 * control silently (see the worker). Offline, the check simply fails: nothing to report.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((registration) => registration.update())
      .catch(() => undefined);
  }, []);

  return null;
}
