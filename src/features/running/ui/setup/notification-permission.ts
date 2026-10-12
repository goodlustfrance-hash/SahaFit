/**
 * "Me prévenir si le suivi s'arrête" in the Chrome checklist (android-web-checklist.tsx): the permission the system
 * notification of an interrupted run needs (service/interruption-notice.ts never asks for it). It is asked only in the
 * runner's tap, only while it is still "default", and nothing is subscribed: Web Push and its opt-in (src/features/push)
 * are left as they are.
 */

export type NotificationPermissionState = NotificationPermission | "unsupported";

/** What is used of the Notification API (old Safari answers through a callback, not a promise). */
export interface NotificationPermissionApi {
  readonly permission: NotificationPermission;
  requestPermission(callback?: (permission: NotificationPermission) => void): Promise<NotificationPermission> | void;
}

const browserApi = (): NotificationPermissionApi | null => (typeof Notification === "undefined" ? null : Notification);

export function readNotificationPermission(api: () => NotificationPermissionApi | null = browserApi): NotificationPermissionState {
  try {
    return api()?.permission ?? "unsupported";
  } catch {
    return "unsupported";
  }
}

/**
 * Asks for the permission when it is still "default" (call it in the tap: Chrome ignores a request without a user
 * gesture). Resolves with the answer, or the current state when there was nothing to ask or the request failed.
 */
export async function requestNotificationPermission(
  api: () => NotificationPermissionApi | null = browserApi,
): Promise<NotificationPermissionState> {
  const current = readNotificationPermission(api);
  const notification = current === "default" ? api() : null;
  if (!notification) return current;
  try {
    return await new Promise<NotificationPermission>((resolve, reject) => {
      const answer = notification.requestPermission(resolve);
      if (answer && typeof answer.then === "function") answer.then(resolve, reject);
    });
  } catch {
    return readNotificationPermission(api);
  }
}
