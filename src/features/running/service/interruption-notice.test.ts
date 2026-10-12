import { describe, expect, it, vi } from "vitest";

import { createInterruptionNotice, INTERRUPTION_NOTIFICATION_TAG } from "./interruption-notice";

import type { Mock } from "vitest";
import type { InterruptionNoticeEnvironment, InterruptionNoticeTexts } from "./interruption-notice";

const TEXTS: InterruptionNoticeTexts = { title: "Run not tracked", body: "Come back", url: "/fr/running" };
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

/** A service worker registration whose notifications stay listed until closed. */
function fakeRegistration() {
  const open: Array<{ title: string; options: Record<string, unknown>; close: Mock<() => void> }> = [];
  const registration = {
    open,
    showNotification: vi.fn(async (title: string, options: Record<string, unknown>) => {
      const entry = {
        title,
        options,
        close: vi.fn<() => void>(() => {
          open.splice(open.indexOf(entry), 1);
        }),
      };
      open.push(entry);
    }),
    getNotifications: vi.fn(async (filter?: { tag?: string }) => open.filter((entry) => entry.options.tag === filter?.tag)),
  };
  return registration;
}

interface SetupOptions {
  permission?: NotificationPermission | null;
  texts?: InterruptionNoticeTexts | null;
  /** Shared with another notice: two pages of the same site (a reload). */
  registration?: ReturnType<typeof fakeRegistration>;
}

function setup(options: SetupOptions = {}) {
  const registration = options.registration ?? fakeRegistration();
  const environment: InterruptionNoticeEnvironment = {
    permission: () => (options.permission === undefined ? "granted" : options.permission),
    registration: async () => registration,
  };
  const notice = createInterruptionNotice(() => (options.texts === undefined ? TEXTS : options.texts), () => environment);
  return { notice, registration };
}

describe("interruption notification", () => {
  it("shows one tagged, vibrating notification that brings the running page back without reloading it", async () => {
    const { notice, registration } = setup();
    notice.hidden();
    await settle();
    expect(registration.showNotification).toHaveBeenCalledWith("Run not tracked", {
      body: "Come back",
      tag: INTERRUPTION_NOTIFICATION_TAG,
      renotify: true,
      requireInteraction: false,
      vibrate: expect.any(Array),
      icon: "/android-chrome-192x192.png",
      badge: "/icons/badge-96.png",
      data: { url: "/fr/running", focusOnly: true },
    });
    notice.visible();
    await settle();
    expect(registration.open).toHaveLength(0);
  });

  it("never asks for the permission: nothing without it, without the API or without texts", async () => {
    for (const options of [{ permission: "default" as const }, { permission: "denied" as const }, { permission: null }, { texts: null }]) {
      const { notice, registration } = setup(options);
      notice.hidden();
      await settle();
      expect(registration.showNotification).not.toHaveBeenCalled();
    }
  });

  it("shows nothing when the page is back before the worker answers, and closes one that appears after", async () => {
    const quick = setup();
    quick.notice.hidden();
    quick.notice.visible();
    await settle();
    expect(quick.registration.showNotification).not.toHaveBeenCalled();

    const slow = setup();
    let finishShow = () => undefined as void;
    const show = slow.registration.showNotification.getMockImplementation();
    slow.registration.showNotification.mockImplementationOnce(async (title, options) => {
      await new Promise<void>((resolve) => {
        finishShow = resolve;
      });
      await show?.(title, options);
    });
    slow.notice.hidden();
    await settle();
    expect(slow.registration.showNotification).toHaveBeenCalledTimes(1);
    slow.notice.visible();
    finishShow();
    await settle();
    await settle();
    expect(slow.registration.getNotifications).toHaveBeenCalled();
    expect(slow.registration.open).toHaveLength(0);
  });

  it("closes a notice left by an earlier page (tab discarded, then reloaded) once the page of the run is visible", async () => {
    const registration = fakeRegistration();
    const earlier = setup({ registration });
    earlier.notice.hidden();
    await settle();
    expect(registration.open).toHaveLength(1);
    const other = { title: "Coach alert", options: { tag: "coach-alert" }, close: vi.fn<() => void>() };
    registration.open.push(other);

    // The new page never showed it: it closes it all the same, and only it
    const reloaded = setup({ registration });
    reloaded.notice.visible();
    await settle();
    expect(registration.open).toEqual([other]);
    // Safe to repeat
    reloaded.notice.visible();
    await settle();
    expect(registration.open).toEqual([other]);
    expect(other.close).not.toHaveBeenCalled();
  });

  it("asks nothing of the worker without the Notification API", async () => {
    const { notice, registration } = setup({ permission: null });
    notice.visible();
    await settle();
    expect(registration.getNotifications).not.toHaveBeenCalled();
  });
});
