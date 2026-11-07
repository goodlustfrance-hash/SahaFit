import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import { NotInIosApp } from "./not-in-ios-app";

import type { NativePlatform } from "@/shared/lib/native/store-app";

const app = vi.hoisted(() => ({ platform: null as NativePlatform | null, galaxyStore: false }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
// Capacitor's answers once the page has hydrated
vi.mock("@/shared/lib/native/use-native-app", () => ({
  useNativePlatform: () => app.platform,
  useIsGalaxyStoreBuild: () => app.galaxyStore,
}));

// The page comes as createElement's third argument, as JSX passes children
const props = { homeHref: "/fr" } as Parameters<typeof NotInIosApp>[0];
const render = () => renderToStaticMarkup(createElement(NotInIosApp, props, createElement("main", { id: "download" })));

describe("the download pages' second guard", () => {
  beforeEach(() => {
    app.platform = null;
    app.galaxyStore = false;
  });

  it("keeps the page on the website and in the Android app installed from saha-fit.com", () => {
    expect(render()).toContain("id=\"download\"");
    app.platform = "android";
    expect(render()).toContain("id=\"download\"");
  });

  it("leaves nothing on screen in the iPhone app (Apple guideline 3.1.1)", () => {
    app.platform = "ios";
    expect(render()).toBe("");
  });

  it("leaves nothing on screen in the Galaxy Store build (Samsung rules 1.1.8, 1.2.8 and 3.2.2)", () => {
    app.platform = "android";
    app.galaxyStore = true;
    expect(render()).toBe("");
  });
});
