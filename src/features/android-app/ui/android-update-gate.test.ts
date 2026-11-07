import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import { AndroidUpdateGate } from "./android-update-gate";

import type { NativePlatform } from "@/shared/lib/native/store-app";

const app = vi.hoisted(() => ({ platform: null as NativePlatform | null, galaxyStore: false }));

// The banner's chunk stands as a marker: whether the gate mounts it is all this checks
vi.mock("next/dynamic", () => ({ default: () => () => createElement("div", { id: "android-update-banner" }) }));
// Capacitor's answers once the page has hydrated
vi.mock("@/shared/lib/native/use-native-app", () => ({
  useNativePlatform: () => app.platform,
  useIsGalaxyStoreBuild: () => app.galaxyStore,
}));

const render = () => renderToStaticMarkup(createElement(AndroidUpdateGate));

describe("the Android app's update banner", () => {
  beforeEach(() => {
    app.platform = null;
    app.galaxyStore = false;
  });

  it("is mounted in the Android app installed from saha-fit.com", () => {
    app.platform = "android";
    expect(render()).toContain("id=\"android-update-banner\"");
  });

  it("is never mounted in the Galaxy Store build: its updates come from the store (Samsung rules 1.1.8, 3.2.2)", () => {
    app.platform = "android";
    app.galaxyStore = true;
    expect(render()).toBe("");
  });

  it("is never mounted on the website nor in the iPhone app", () => {
    for (const platform of [null, "ios"] as const) {
      app.platform = platform;
      expect(render()).toBe("");
    }
  });
});
