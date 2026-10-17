import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import { ShareAppPage } from "./share-app-page";

const native = vi.hoisted(() => ({ inApp: false }));

// The keys themselves stand for the texts
vi.mock("locales/client", () => ({ useI18n: () => (key: string) => key }));
vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => createElement("img", { alt, src }),
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/shared/lib/native/use-native-app", () => ({ useIsNativeApp: () => native.inApp }));

const render = () => renderToStaticMarkup(createElement(ShareAppPage));

describe("ShareAppPage", () => {
  beforeEach(() => {
    native.inApp = false;
  });

  it("offers the website's install section, then the sharing", () => {
    const html = render();
    expect(html).toContain("share_app.install_title");
    expect(html).toContain("share_app.install_subtitle");
    expect(html).toContain("share_app.install_button");
    expect(html).toContain("share_app.whatsapp");
    expect(html).toContain("share_app.copy_link");
  });

  it("leaves the install section out of the iPhone and Android apps and keeps the sharing", () => {
    native.inApp = true;
    const html = render();
    expect(html).not.toContain("share_app.install_");
    expect(html).not.toContain("share_app.installed");
    expect(html).not.toContain("_steps");
    expect(html).toContain("share_app.title");
    expect(html).toContain("share_app.share_button");
    expect(html).toContain("share_app.whatsapp");
    expect(html).toContain("share_app.copy_link");
    expect(html).toContain("https://wa.me/?text=");
  });
});
