import { describe, expect, it, vi } from "vitest";

import { readNotificationPermission, requestNotificationPermission } from "./notification-permission";

import type { NotificationPermissionApi } from "./notification-permission";

/** The Notification API of a browser, answering `answer` to a request (promise, or callback as old Safari). */
function fakeNotification(permission: NotificationPermission, answer: NotificationPermission = "granted", style: "promise" | "callback" = "promise") {
  const api = {
    permission,
    requestPermission: vi.fn((callback?: (value: NotificationPermission) => void) => {
      api.permission = answer;
      if (style === "callback") {
        callback?.(answer);
        return undefined;
      }
      return Promise.resolve(answer);
    }),
  } satisfies NotificationPermissionApi;
  return api;
}

describe("permission of the interruption alert (Chrome checklist)", () => {
  it("asks only while it is still undecided, with the browser's answer", async () => {
    const undecided = fakeNotification("default", "granted");
    expect(readNotificationPermission(() => undecided)).toBe("default");
    await expect(requestNotificationPermission(() => undecided)).resolves.toBe("granted");
    expect(undecided.requestPermission).toHaveBeenCalledTimes(1);

    const refused = fakeNotification("default", "denied", "callback");
    await expect(requestNotificationPermission(() => refused)).resolves.toBe("denied");

    for (const permission of ["granted", "denied"] as const) {
      const decided = fakeNotification(permission);
      await expect(requestNotificationPermission(() => decided)).resolves.toBe(permission);
      expect(decided.requestPermission).not.toHaveBeenCalled();
    }
  });

  it("asks in the tap itself: the request starts before anything is awaited", () => {
    const undecided = fakeNotification("default");
    void requestNotificationPermission(() => undecided);
    expect(undecided.requestPermission).toHaveBeenCalledTimes(1);
  });

  it("says unsupported without the API, and the current state when the request fails", async () => {
    expect(readNotificationPermission(() => null)).toBe("unsupported");
    await expect(requestNotificationPermission(() => null)).resolves.toBe("unsupported");
    expect(
      readNotificationPermission(() => {
        throw new Error("SecurityError");
      }),
    ).toBe("unsupported");

    const failing = fakeNotification("default");
    failing.requestPermission.mockImplementationOnce(() => Promise.reject(new Error("NotAllowedError")));
    await expect(requestNotificationPermission(() => failing)).resolves.toBe("default");
    const throwing = fakeNotification("default");
    throwing.requestPermission.mockImplementationOnce(() => {
      throw new TypeError("Illegal invocation");
    });
    await expect(requestNotificationPermission(() => throwing)).resolves.toBe("default");
  });
});
