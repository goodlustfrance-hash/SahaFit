import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import { ShareAppPage } from "./share-app-page";
import { ShareAppClient } from "./share-app-client";

const request = vi.hoisted(() => ({ userAgent: "", inApp: false }));

// The keys themselves stand for the texts
vi.mock("locales/client", () => ({ useI18n: () => (key: string) => key }));
vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => createElement("img", { alt, src }),
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": request.userAgent }) }));
// Capacitor's answer: false in the server render, as for any first render
vi.mock("@/shared/lib/native/use-native-app", () => ({ useIsNativeApp: () => request.inApp }));

const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36";

/** The HTML the server sends for this user agent. */
const renderPage = async (userAgent: string) => {
  request.userAgent = userAgent;
  return renderToStaticMarkup(await ShareAppPage());
};

const expectSharingOnly = (html: string) => {
  expect(html).not.toContain("share_app.install_");
  expect(html).not.toContain("share_app.installed");
  expect(html).not.toContain("_steps");
  expect(html).toContain("share_app.title");
  expect(html).toContain("share_app.share_button");
  expect(html).toContain("share_app.whatsapp");
  expect(html).toContain("share_app.copy_link");
  expect(html).toContain("https://wa.me/?text=");
};

describe("ShareAppPage", () => {
  beforeEach(() => {
    request.userAgent = "";
    request.inApp = false;
  });

  it("offers the website's install section, then the sharing", async () => {
    for (const userAgent of [SAFARI, CHROME_ANDROID, ""]) {
      const html = await renderPage(userAgent);
      expect(html).toContain("share_app.install_title");
      expect(html).toContain("share_app.install_subtitle");
      expect(html).toContain("share_app.install_button");
      expect(html).toContain("share_app.whatsapp");
      expect(html).toContain("share_app.copy_link");
    }
  });

  it("never sends the install section to the iPhone or Android app, even on a full load, and keeps the sharing", async () => {
    expectSharingOnly(await renderPage(`${SAFARI} SahaFitApp/ios`));
    expectSharingOnly(await renderPage(`${CHROME_ANDROID} SahaFitApp/android SahaFitPush/fcm`));
  });

  it("leaves the install section out when Capacitor answers, even without the app's user agent", () => {
    request.inApp = true;
    expectSharingOnly(renderToStaticMarkup(createElement(ShareAppClient, { inApp: false })));
  });
});
