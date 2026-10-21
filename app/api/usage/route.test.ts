import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { POST } from "./route";

const mocks = vi.hoisted(() => ({ incrementUsage: vi.fn() }));

vi.mock("@/features/usage/server/usage.server", () => ({ incrementUsage: mocks.incrementUsage }));
// better-auth's list of the site's own origins, without loading the whole auth set-up
vi.mock("@/features/auth/lib/better-auth", () => ({ TRUSTED_ORIGINS: ["https://saha-fit.com", "https://www.saha-fit.com"] }));

const BROWSER = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

let address = 0;

const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new NextRequest("https://saha-fit.com/api/usage", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": BROWSER,
        "sec-fetch-site": "same-origin",
        // A new connection for each test: the limit of one never spills into another
        "x-real-ip": `203.0.113.${address}`,
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

beforeEach(() => {
  address += 1;
  mocks.incrementUsage.mockReset().mockResolvedValue(undefined);
});

describe("POST /api/usage", () => {
  it("counts an event of a page of the website, and answers 204 with nothing", async () => {
    const response = await post({ event: "visit", label: "instagram" });
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.incrementUsage).toHaveBeenCalledWith("visit", "instagram");
  });

  it("keeps a visit's source, and only the event's own labels for the other events (\"other\" for anything else)", async () => {
    await post({ event: "visit", label: "Google.com" });
    await post({ event: "guest_start", label: "rounds" });
    await post({ event: "paywall", label: "gps" });
    await post({ event: "offers", label: "direct" });
    await post({ event: "offers", label: "coach" });
    // A script's own labels: never a row of their own
    await post({ event: "paywall", label: "buy-pills.example.com" });
    await post({ event: "guest_start", label: "spam-1" });
    await post({ event: "offers", label: "x".repeat(300) });
    await post({ event: "guest_finish" });
    expect(mocks.incrementUsage.mock.calls).toEqual([
      ["visit", "google.com"],
      ["guest_start", "rounds"],
      ["paywall", "gps"],
      ["offers", "direct"],
      ["offers", "coach"],
      ["paywall", "other"],
      ["guest_start", "other"],
      ["offers", "other"],
      ["guest_finish", "other"],
    ]);
  });

  it("accepts a trusted Origin when the browser does not say same-origin", async () => {
    await post({ event: "guest_start", label: "builder" }, { "sec-fetch-site": "", origin: "https://www.saha-fit.com" });
    expect(mocks.incrementUsage).toHaveBeenCalledWith("guest_start", "builder");
  });

  it("never counts the store apps, robots or another site, and still answers 204", async () => {
    const refused = [
      await post({ event: "visit" }, { "user-agent": `${BROWSER} SahaFitApp/ios SahaFitBuild/7` }),
      await post({ event: "visit" }, { "user-agent": `${BROWSER} SahaFitApp/android` }),
      await post({ event: "visit" }, { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }),
      await post({ event: "visit" }, { "sec-fetch-site": "cross-site", origin: "https://evil.example" }),
      await post({ event: "visit" }, { "sec-fetch-site": "" }),
    ];
    expect(refused.map((response) => response.status)).toEqual([204, 204, 204, 204, 204]);
    expect(mocks.incrementUsage).not.toHaveBeenCalled();
  });

  it("refuses the events the server counts itself, unknown events and bodies that are not JSON", async () => {
    await post({ event: "signup", label: "email" });
    await post({ event: "signup_source", label: "insta" });
    await post({ event: "purchase" });
    await post("event=visit", { "content-type": "text/plain" });
    await post("{not json");
    await post({ event: "visit", label: "x".repeat(2000) });
    expect(mocks.incrementUsage).not.toHaveBeenCalled();
  });

  it("stops counting a connection over its hourly limit", async () => {
    for (let i = 0; i < 70; i += 1) await post({ event: "paywall", label: "gps" });
    expect(mocks.incrementUsage).toHaveBeenCalledTimes(60);
  });
});
