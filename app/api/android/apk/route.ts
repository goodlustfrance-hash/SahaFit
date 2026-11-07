import { NextResponse } from "next/server";
import { rtlLocales } from "locales/types";

import type { NextRequest } from "next/server";

import { isGalaxyStoreApp, storeAppFromUserAgent } from "@/shared/lib/native/store-app";
import { paths } from "@/shared/constants/paths";
import { LOCALE_CHOICE_COOKIE, preferredLocale } from "@/shared/constants/locale-preference";
import { getLatestAndroidRelease } from "@/features/android-app/server/latest-release.server";
import { androidPageTexts } from "@/features/android-app/i18n/android-page-texts";

export const dynamic = "force-dynamic";

/**
 * GET /api/android/apk — the download button of saha-fit.com/android: a redirect to the APK of the latest release (its
 * address was checked by parseLatestRelease), so a shared link always gives the newest version. While nothing is
 * published, back to the download page ("coming soon") in the language of ?locale=, else the visitor's. When the store
 * cannot be read this time: a 503 page with a retry button, never "coming soon" (a release is probably published).
 */
export async function GET(request: NextRequest) {
  const locale = downloadPageLocale(request);
  // The iPhone app never gets anything about the APK (Apple guidelines 3.1.1 and 4.x), like saha-fit.com/android, nor
  // the Galaxy Store build, which is updated by its store only (Samsung rules 1.1.8, 1.2.8 and 3.2.2)
  const userAgent = request.headers.get("user-agent");
  if (storeAppFromUserAgent(userAgent) === "ios" || isGalaxyStoreApp(userAgent)) {
    const home = NextResponse.redirect(new URL(`/${locale}`, request.url), 302);
    home.headers.set("Cache-Control", "no-store");
    return home;
  }
  const read = await getLatestAndroidRelease();
  if (read.status === "unavailable") return unavailablePage(locale);
  const response =
    read.status === "published"
      ? NextResponse.redirect(read.release.apkUrl, 302)
      : NextResponse.redirect(new URL(`/${locale}${paths.androidApp}`, request.url), 302);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function downloadPageLocale(request: NextRequest) {
  return preferredLocale(
    request.nextUrl.searchParams.get("locale") || request.cookies.get(LOCALE_CHOICE_COOKIE)?.value || request.cookies.get("Next-Locale")?.value,
  );
}

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A page of its own (no app shell, nothing to load): the message and a button that asks again for the same file. */
function unavailablePage(locale: ReturnType<typeof preferredLocale>) {
  const t = androidPageTexts(locale);
  const retry = escapeHtml(`/api/android/apk?locale=${encodeURIComponent(locale)}`);
  const html = `<!doctype html>
<html lang="${locale}" dir="${rtlLocales.includes(locale) ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#0b0a09">
<title>${escapeHtml(t.unavailable_title)}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; min-height: 100dvh; display: flex; align-items: center; justify-content: center; padding: 24px 16px;
         background: radial-gradient(circle at 50% 0%, #451a03 0%, #0b0a09 65%); color: #f7f1e8; text-align: center;
         font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { width: 100%; max-width: 420px; padding: 28px 20px; border-radius: 28px; background: #17120d; border: 1px solid rgba(251, 191, 36, 0.3); }
  .brand { margin: 0; font-size: 11px; font-weight: 700; letter-spacing: 0.3em; text-transform: uppercase; color: #fcd34d; }
  h1 { margin: 16px 0 8px; font-size: 1.375rem; font-weight: 900; line-height: 1.25; overflow-wrap: anywhere; }
  p { margin: 0; line-height: 1.5; color: rgba(247, 241, 232, 0.8); overflow-wrap: anywhere; }
  a { display: flex; align-items: center; justify-content: center; min-height: 48px; margin-top: 24px; padding: 12px 20px;
      border-radius: 999px; background: linear-gradient(90deg, #fcd34d, #f97316); color: #451a03; font-weight: 900;
      text-decoration: none; }
  [dir="rtl"] a { background: linear-gradient(270deg, #fcd34d, #f97316); }
  a:focus-visible { outline: 3px solid #fde68a; outline-offset: 3px; }
</style>
</head>
<body>
<main>
  <p class="brand">SahaFit</p>
  <h1>${escapeHtml(t.unavailable_title)}</h1>
  <p>${escapeHtml(t.unavailable_text)}</p>
  <a href="${retry}" rel="nofollow">${escapeHtml(t.retry_button)}</a>
</main>
</body>
</html>`;
  return new Response(html, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": "60",
      "X-Robots-Tag": "noindex",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}
