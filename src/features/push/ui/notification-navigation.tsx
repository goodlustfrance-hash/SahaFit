"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BellRing, ChevronRight, X } from "lucide-react";
import { useI18n } from "locales/client";

import { notificationNavigatePath, notificationNavigation } from "../model/notification-navigation";
import { createHeldNotification, runInProgress } from "../model/held-notification";

import type { HeldNotification } from "../model/held-notification";

import { getRunTracker } from "@/features/running/service/run-tracker";

/** One per page, like the tracker it follows (created in the browser only). */
let heldNotification: HeldNotification | null = null;
const held = () => (heldNotification ??= createHeldNotification(getRunTracker()));
const subscribeHeld = (listener: () => void) => held().subscribe(listener);
const getHeld = () => held().getSnapshot();
const getServerHeld = () => null;

/**
 * A notification tapped while a window of the site is open: public/sw.js focuses that window and asks it for the page
 * (model/notification-navigation.ts). The Next router goes there without loading the page again; while a run records
 * or is paused, the runner stays where they are and a small notice offers the page instead (under the black screen,
 * which covers everything). The notice belongs to that run: it goes when the run is finished or discarded
 * (model/held-notification.ts), never staying on the summary or later pages. Mounted once for every page
 * (RunBackgroundServices, in the root layout).
 */
export function NotificationNavigation() {
  const t = useI18n();
  const router = useRouter();
  const heldPath = useSyncExternalStore(subscribeHeld, getHeld, getServerHeld);

  useEffect(() => {
    const container = typeof navigator === "undefined" ? undefined : navigator.serviceWorker;
    if (!container) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin && event.origin !== window.location.origin) return;
      const path = notificationNavigatePath(event.data, window.location.origin);
      if (!path) return;
      const { pathname, search, hash } = window.location;
      const next = notificationNavigation(path, {
        currentPath: pathname + search + hash,
        runInProgress: runInProgress(getRunTracker().getSnapshot()),
      });
      if (next.kind === "navigate") router.push(next.path);
      else if (next.kind === "hold") held().hold(next.path);
    };
    container.addEventListener("message", onMessage);
    // Messages wait in a queue until the page listens (startMessages), whatever the moment it was loaded
    container.startMessages?.();
    return () => container.removeEventListener("message", onMessage);
  }, [router]);

  if (!heldPath) return null;
  return (
    <div
      className="fixed inset-x-4 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-amber-400/60 bg-white p-3 text-sm text-slate-900 shadow-xl dark:bg-slate-900 dark:text-slate-100"
      role="status"
    >
      <BellRing aria-hidden className="h-5 w-5 flex-none text-amber-600 dark:text-amber-300" />
      <p className="min-w-0 flex-1 leading-snug">{t("running.notification_held.text")}</p>
      <Link
        className="flex min-h-11 flex-none items-center gap-1 rounded-full bg-amber-500 px-3 font-bold text-amber-950 !no-underline"
        href={heldPath}
        onClick={() => held().clear()}
      >
        {t("running.notification_held.open")}
        <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
      </Link>
      <button
        aria-label={t("running.notification_held.dismiss")}
        className="flex h-11 w-11 flex-none items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        onClick={() => held().clear()}
        type="button"
      >
        <X aria-hidden className="h-5 w-5" />
      </button>
    </div>
  );
}
