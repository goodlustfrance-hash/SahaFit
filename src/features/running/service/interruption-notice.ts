import type { BackgroundNotice } from "./run-tracker";

/**
 * System notification of a web GPS run whose page was hidden while recording (screen off, another app in front): the
 * browser stops the GPS then, and a runner with the phone in a pocket would only learn it from the summary. It goes
 * through the service worker registration (the only way on Android), only when the permission is already granted
 * (never asked here: the Chrome checklist offers it, ui/setup/notification-permission.ts), with a tag so that a new one
 * replaces the previous, and a vibration. It is closed as soon as the page of the run is visible: at each return, and
 * when a run is started, restored, ended with the data available or deleted in it, since a notice shown by an earlier
 * page (a tab discarded in the background, then reloaded) is closed by nobody else. Tapping it brings the running page back to the front without reloading it
 * (public/sw.js, data.focusOnly: the run lives in that page). The texts come from the UI (setInterruptionNoticeTexts),
 * in the language of the page; without them nothing is shown.
 */

export const INTERRUPTION_NOTIFICATION_TAG = "sahafit-run-interrupted";
const VIBRATION_PATTERN = [300, 150, 300, 150, 600];

export interface InterruptionNoticeTexts {
  title: string;
  body: string;
  /** Path of the running page (/{locale}/running), opened when no window of the site is left. */
  url: string;
}

/** What the notification needs of a ServiceWorkerRegistration (the DOM types lack vibrate and renotify). */
export interface NotificationRegistrationLike {
  showNotification(title: string, options: Record<string, unknown>): Promise<void>;
  getNotifications?(filter?: { tag?: string }): Promise<Array<{ close(): void }>>;
}

export interface InterruptionNoticeEnvironment {
  /** Notification.permission, or null without the Notification API. */
  permission(): NotificationPermission | null;
  registration(): Promise<NotificationRegistrationLike | null>;
}

function browserEnvironment(): InterruptionNoticeEnvironment {
  return {
    permission: () => (typeof Notification === "undefined" ? null : Notification.permission),
    registration: async () => {
      if (typeof navigator === "undefined" || !navigator.serviceWorker?.getRegistration) return null;
      return ((await navigator.serviceWorker.getRegistration()) ?? null) as NotificationRegistrationLike | null;
    },
  };
}

export function createInterruptionNotice(
  texts: () => InterruptionNoticeTexts | null,
  environment: () => InterruptionNoticeEnvironment = browserEnvironment,
): BackgroundNotice {
  // Each hide and each return is a new generation: a notification shown after the page came back is closed at once
  let generation = 0;

  const closeAll = async (registration: NotificationRegistrationLike) => {
    const open = (await registration.getNotifications?.({ tag: INTERRUPTION_NOTIFICATION_TAG })) ?? [];
    for (const notification of open) notification.close();
  };

  return {
    hidden() {
      const current = ++generation;
      const content = texts();
      const env = environment();
      if (!content || env.permission() !== "granted") return;
      void (async () => {
        const registration = await env.registration();
        if (!registration || current !== generation) return;
        await registration.showNotification(content.title, {
          body: content.body,
          tag: INTERRUPTION_NOTIFICATION_TAG,
          renotify: true,
          requireInteraction: false,
          vibrate: VIBRATION_PATTERN,
          icon: "/android-chrome-192x192.png",
          badge: "/icons/badge-96.png",
          data: { url: content.url, focusOnly: true },
        });
        // Back on screen while it was being shown
        if (current !== generation) await closeAll(registration);
      })().catch(() => undefined);
    },

    // Closed through the registration, whoever showed it (this page or an earlier one): safe to repeat
    visible() {
      generation++;
      const env = environment();
      if (env.permission() === null) return;
      void env
        .registration()
        .then((registration) => (registration ? closeAll(registration) : undefined))
        .catch(() => undefined);
    },
  };
}

let currentTexts: InterruptionNoticeTexts | null = null;

/** The localized texts, given by the UI (use-run-announcements.ts) whenever the language changes. */
export function setInterruptionNoticeTexts(texts: InterruptionNoticeTexts | null): void {
  currentTexts = texts;
}

/** The notice of the page's tracker (getRunTracker). */
export function createBrowserInterruptionNotice(): BackgroundNotice {
  return createInterruptionNotice(() => currentTexts);
}
