import { describe, expect, it } from "vitest";

import { NOTIFICATION_NAVIGATE_MESSAGE, notificationNavigatePath, notificationNavigation } from "./notification-navigation";

const ORIGIN = "https://saha-fit.com";
const message = (path: unknown) => ({ type: NOTIFICATION_NAVIGATE_MESSAGE, path });

describe("page asked by a tapped notification (service worker message)", () => {
  it("keeps the path, query and hash of a page of the site", () => {
    expect(notificationNavigatePath(message("/fr/coach/alerts"), ORIGIN)).toBe("/fr/coach/alerts");
    expect(notificationNavigatePath(message("/fr/coach/alerts?student=7#latest"), ORIGIN)).toBe("/fr/coach/alerts?student=7#latest");
    expect(notificationNavigatePath(message("/fr/a/../running"), ORIGIN)).toBe("/fr/running");
  });

  it("ignores other messages, other sites and anything that is not a path", () => {
    for (const data of [
      message("/\\evil.example"),
      message("//evil.example/fr"),
      message("\\\\evil.example"),
      message("https://evil.example/fr"),
      message(`${ORIGIN}/fr`),
      message("javascript:alert(1)"),
      message(42),
      message(`/${"a".repeat(2_001)}`),
      { type: "cache-page", path: "/fr/hiit" },
      { path: "/fr" },
      "notification-navigate",
      null,
    ]) {
      expect(notificationNavigatePath(data, ORIGIN)).toBeNull();
    }
  });

  it("moves with the router, does nothing on the same page, and keeps a run on its screen", () => {
    expect(notificationNavigation("/fr/coach/alerts", { currentPath: "/fr", runInProgress: false })).toEqual({
      kind: "navigate",
      path: "/fr/coach/alerts",
    });
    expect(notificationNavigation("/fr/coach/alerts", { currentPath: "/fr/coach/alerts", runInProgress: false })).toEqual({ kind: "none" });
    // An address without a language is the same page as the one the window shows with it
    expect(notificationNavigation("/coach/alerts", { currentPath: "/fr/coach/alerts", runInProgress: false })).toEqual({ kind: "none" });
    expect(
      notificationNavigation("/coach/alerts?student=7", { currentPath: "/zh-CN/coach/alerts?student=7", runInProgress: false }),
    ).toEqual({
      kind: "none",
    });
    expect(notificationNavigation("/fr", { currentPath: "/", runInProgress: false })).toEqual({ kind: "none" });
    expect(notificationNavigation("/coach/alerts", { currentPath: "/fr/coach", runInProgress: false })).toEqual({
      kind: "navigate",
      path: "/coach/alerts",
    });
    expect(notificationNavigation("/fresh", { currentPath: "/fr/esh", runInProgress: false })).toEqual({
      kind: "navigate",
      path: "/fresh",
    });
    expect(notificationNavigation("/fr/coach/alerts", { currentPath: "/fr/running", runInProgress: true })).toEqual({
      kind: "hold",
      path: "/fr/coach/alerts",
    });
  });
});
