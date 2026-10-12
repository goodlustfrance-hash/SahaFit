import { type NextRequest } from "next/server";
import { rtlLocales } from "locales/types";

import type { Locale } from "locales/types";
import type { AppReturn } from "@/features/billing/model/app-return";

import { appReturnDeepLink, appReturnLocale, readAppReturn } from "@/features/billing/model/app-return";
import { billingZhCN } from "@/features/billing/i18n/billing.zh-CN";
import { billingRu } from "@/features/billing/i18n/billing.ru";
import { billingPt } from "@/features/billing/i18n/billing.pt";
import { billingFr } from "@/features/billing/i18n/billing.fr";
import { billingEs } from "@/features/billing/i18n/billing.es";
import { billingEn } from "@/features/billing/i18n/billing.en";
import { billingAr } from "@/features/billing/i18n/billing.ar";

export const dynamic = "force-dynamic";

type Texts = Record<keyof typeof billingEn.app_return, string>;

const TEXTS: Record<Locale, Texts> = {
  fr: billingFr.app_return,
  en: billingEn.app_return,
  es: billingEs.app_return,
  pt: billingPt.app_return,
  ru: billingRu.app_return,
  "zh-CN": billingZhCN.app_return,
  ar: billingAr.app_return,
};

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const ICON_PATHS = {
  success: "<path d=\"M20 6 9 17l-5-5\"/>",
  cancel: "<path d=\"M18 6 6 18M6 6l12 12\"/>",
  back: "<rect x=\"6\" y=\"2\" width=\"12\" height=\"20\" rx=\"3\"/><path d=\"M11 18h2\"/>",
};

/** What the page says: how the payment went, or simply the way back (the portal, an address SahaFit did not build). */
function message(appReturn: AppReturn | null, texts: Texts): { icon: keyof typeof ICON_PATHS; title: string; text: string | null } {
  if (!appReturn) return { icon: "back", title: texts.back_title, text: null };
  if (appReturn.kind === "portal") return { icon: "back", title: texts.back_title, text: texts.portal_text };
  if (appReturn.status === "cancel") return { icon: "cancel", title: texts.cancel_title, text: texts.cancel_text };
  return { icon: "success", title: texts.success_title, text: appReturn.kind === "credits" ? texts.credits_text : texts.checkout_text };
}

/**
 * GET /api/billing/app-return?kind=…&status=…&locale=…[&session_id=…] — where Stripe ends for the Android app (Checkout,
 * the customer portal), in the Chrome tab the app opened, which is usually not signed in: no session is read. The page
 * says how it went in the member's language and opens the app at once with its deep link, with a button for a phone
 * that asks for a tap. Only checked values reach the deep link (model/app-return.ts): never an address from the query.
 */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const locale = appReturnLocale(params);
  const appReturn = readAppReturn(params);
  const deepLink = appReturnDeepLink(appReturn);
  const texts = TEXTS[locale];
  const { icon, title, text } = message(appReturn, texts);
  const href = escapeHtml(deepLink);
  const html = `<!doctype html>
<html lang="${locale}" dir="${rtlLocales.includes(locale) ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#0f0f10">
<title>SahaFit</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; min-height: 100dvh; display: flex; align-items: center; justify-content: center; padding: 24px 16px;
         background: radial-gradient(circle at 50% 0%, #451a03 0%, #0f0f10 65%); color: #fafaf9; text-align: center;
         font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { width: 100%; max-width: 420px; padding: 28px 20px; border-radius: 28px; background: #1c1917; border: 1px solid rgba(251, 191, 36, 0.35);
         box-shadow: 0 24px 60px -28px rgba(245, 158, 11, 0.8); }
  .brand { margin: 0; font-size: 11px; font-weight: 700; letter-spacing: 0.3em; text-transform: uppercase; color: #fcd34d; }
  .icon { width: 56px; height: 56px; margin: 16px auto 0; border-radius: 18px; display: flex; align-items: center; justify-content: center;
          background: linear-gradient(135deg, #fcd34d, #f97316); color: #451a03; }
  .icon.cancel { background: rgba(250, 250, 249, 0.1); color: #fafaf9; }
  h1 { margin: 16px 0 8px; font-size: 1.5rem; font-weight: 900; line-height: 1.25; overflow-wrap: anywhere; }
  p { margin: 0; line-height: 1.5; color: rgba(250, 250, 249, 0.82); overflow-wrap: anywhere; }
  a { display: flex; align-items: center; justify-content: center; min-height: 48px; margin-top: 24px; padding: 12px 20px;
      border-radius: 16px; background: linear-gradient(90deg, #fbbf24, #f97316); color: #451a03; font-weight: 900; text-decoration: none; }
  [dir="rtl"] a { background: linear-gradient(270deg, #fbbf24, #f97316); }
  a:focus-visible { outline: 3px solid #fde68a; outline-offset: 3px; }
  .hint { margin-top: 12px; font-size: 0.8125rem; color: rgba(250, 250, 249, 0.6); }
</style>
</head>
<body>
<main>
  <p class="brand">SahaFit</p>
  <div class="icon${icon === "cancel" ? " cancel" : ""}" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[icon]}</svg></div>
  <h1>${escapeHtml(title)}</h1>
  ${text ? `<p>${escapeHtml(text)}</p>` : ""}
  <a href="${href}">${escapeHtml(texts.button)}</a>
  <p class="hint">${escapeHtml(texts.close_hint)}</p>
</main>
<script>location.replace(${JSON.stringify(deepLink).replace(/</g, "\\u003c")});</script>
</body>
</html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      // The address carries the Checkout session: it is never sent on to another site
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}
