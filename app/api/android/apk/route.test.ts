import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ getLatestAndroidRelease: vi.fn() }));
vi.mock("@/features/android-app/server/latest-release.server", () => mocks);

import { GET } from "./route";

const APK = "https://abc123xyz.public.blob.vercel-storage.com/android/sahafit-1.2.0-7.apk";

beforeEach(() => {
  mocks.getLatestAndroidRelease.mockReset().mockResolvedValue({ status: "published", release: { versionCode: 7, apkUrl: APK } });
});

describe("/api/android/apk", () => {
  it("sends the download to the APK of the latest release, never cached", async () => {
    const response = await GET(new NextRequest("https://saha-fit.com/api/android/apk?locale=en"));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(APK);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("goes back to the download page while nothing is published, in the language asked", async () => {
    mocks.getLatestAndroidRelease.mockResolvedValue({ status: "none" });
    const response = await GET(new NextRequest("https://saha-fit.com/api/android/apk?locale=ar"));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://saha-fit.com/ar/android");
  });

  it("else in the language the visitor picked, then the site's French", async () => {
    mocks.getLatestAndroidRelease.mockResolvedValue({ status: "none" });
    const picked = new NextRequest("https://saha-fit.com/api/android/apk", { headers: { cookie: "sahafit-locale=es; Next-Locale=fr" } });
    expect((await GET(picked)).headers.get("location")).toBe("https://saha-fit.com/es/android");
    const unknown = new NextRequest("https://saha-fit.com/api/android/apk?locale=xx");
    expect((await GET(unknown)).headers.get("location")).toBe("https://saha-fit.com/fr/android");
  });

  it("sends the iPhone app home without reading the release (nothing about the APK there)", async () => {
    const iosApp = new NextRequest("https://saha-fit.com/api/android/apk?locale=en", {
      headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 SahaFitApp/ios" },
    });
    const response = await GET(iosApp);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://saha-fit.com/en");
    expect(mocks.getLatestAndroidRelease).not.toHaveBeenCalled();
  });

  it("sends the Galaxy Store build home without reading the release (updated by its store only)", async () => {
    const galaxyApp = new NextRequest("https://saha-fit.com/api/android/apk?locale=ar", {
      headers: {
        "user-agent": "Mozilla/5.0 (Linux; Android 15) Chrome/141.0 Mobile SahaFitApp/android SahaFitStore/galaxy SahaFitPush/fcm",
      },
    });
    const response = await GET(galaxyApp);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://saha-fit.com/ar");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.getLatestAndroidRelease).not.toHaveBeenCalled();
  });

  it("still gives the APK to the site's Android app (its update button)", async () => {
    const siteApp = new NextRequest("https://saha-fit.com/api/android/apk?locale=en", {
      headers: { "user-agent": "Mozilla/5.0 (Linux; Android 15) Chrome/141.0 Mobile SahaFitApp/android SahaFitPush/fcm" },
    });
    expect((await GET(siteApp)).headers.get("location")).toBe(APK);
  });

  it("answers a 503 page with a retry button when the store cannot be read, never 'coming soon'", async () => {
    mocks.getLatestAndroidRelease.mockResolvedValue({ status: "unavailable" });
    const response = await GET(new NextRequest("https://saha-fit.com/api/android/apk?locale=ar"));
    expect(response.status).toBe(503);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("retry-after")).toBe("60");
    const html = await response.text();
    expect(html).toContain("<html lang=\"ar\" dir=\"rtl\">");
    expect(html).toContain("التنزيل غير متاح مؤقتاً");
    expect(html).toContain("href=\"/api/android/apk?locale=ar\"");

    const french = await (await GET(new NextRequest("https://saha-fit.com/api/android/apk?locale=<script>"))).text();
    expect(french).toContain("<html lang=\"fr\" dir=\"ltr\">");
    expect(french).toContain("Réessayer");
    expect(french).not.toContain("<script>");
  });
});
