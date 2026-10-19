import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import { IphonePage } from "./iphone-page";

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => createElement("img", { alt, src }),
}));

const render = (props: Parameters<typeof IphonePage>[0]) => renderToStaticMarkup(createElement(IphonePage, props));

describe("saha-fit.com/iphone", () => {
  it("gives the four steps to every visitor, in the server's HTML", () => {
    for (const visitor of ["iphone", "android", "android-app", "desktop"] as const) {
      const html = render({ locale: "fr", visitor, signedIn: false });
      expect(html).toContain("id=\"etapes\"");
      expect(html.match(/<li /g)).toHaveLength(4);
      expect(html).toContain("Touche «\u00a0Partager\u00a0»");
    }
  });

  it("sends a visitor to sign-up, a member to SahaFit, and both to the plans of the site", () => {
    const visitor = render({ locale: "en", visitor: "iphone", signedIn: false });
    expect(visitor).toContain("href=\"/en/auth/signup\"");
    expect(visitor).toContain("Create my free account");
    expect(visitor).toContain("href=\"/en/abonnement\"");
    const member = render({ locale: "en", visitor: "iphone", signedIn: true });
    expect(member).not.toContain("/auth/signup");
    expect(member).toContain("Open SahaFit");
    expect(member).toContain("href=\"/en/abonnement\"");
  });

  it("points Android visitors to the Android app and computers to the phone", () => {
    expect(render({ locale: "fr", visitor: "android", signedIn: false })).toContain("href=\"/fr/android\"");
    // Inside the Android app: no "install the Android app instead"
    expect(render({ locale: "fr", visitor: "android-app", signedIn: false })).not.toContain("href=\"/fr/android\"");
    const desktop = render({ locale: "fr", visitor: "desktop", signedIn: false });
    expect(desktop).toContain("Sur ordinateur\u00a0?");
    expect(desktop).not.toContain("href=\"/fr/android\"");
    expect(render({ locale: "fr", visitor: "iphone", signedIn: false })).not.toContain("href=\"/fr/android\"");
  });

  it("says the one limit of the web app: GPS stops when the screen locks", () => {
    expect(render({ locale: "fr", visitor: "iphone", signedIn: false })).toContain("le GPS s&#x27;arrête quand l&#x27;écran se verrouille");
  });
});
