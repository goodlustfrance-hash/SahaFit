/**
 * "J'ai compris" of the Chrome checklist (android-web-checklist.tsx), remembered on this device: once acknowledged the
 * card folds into a link. A storage that fails (private mode, blocked site data) shows the card again, never an error.
 */

export const ANDROID_CHECKLIST_KEY = "sahafit.running.androidChecklistSeen";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const browserStorage = (): StorageLike | null => (typeof window === "undefined" ? null : window.localStorage);

export function readChecklistAcknowledged(storage: () => StorageLike | null = browserStorage): boolean {
  try {
    return storage()?.getItem(ANDROID_CHECKLIST_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeChecklistAcknowledged(storage: () => StorageLike | null = browserStorage): void {
  try {
    storage()?.setItem(ANDROID_CHECKLIST_KEY, "1");
  } catch {
    // private mode: the card simply shows again next time
  }
}
