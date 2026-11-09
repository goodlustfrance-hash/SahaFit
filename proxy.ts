// middleware.ts
import { createI18nMiddleware } from "next-international/middleware";
import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

import { storeAppFromUserAgent } from "@/shared/lib/native/store-app";
import { LOCALE_CHOICE_COOKIE, preferredLocale, storeAppLocale } from "@/shared/constants/locale-preference";
import { isLinkPreviewOfProgram, isMembersOnlyPath, isNextDataPath, membersSignUpHref, splitLocalePath } from "@/shared/constants/access";

/** The language of the last address that had one, for a visitor who picked none in the selector. */
const URL_LOCALE_COOKIE = "sahafit-url-locale";

const I18nMiddleware = createI18nMiddleware({
  locales: ["en", "fr", "es", "zh-CN", "ru", "pt", "ar"],
  defaultLocale: "fr",
  urlMappingStrategy: "rewrite",
  // Never the browser's language here: proxy() always sets the request's Next-Locale cookie first (see below)
  resolveLocaleFromRequest: () => "fr",
});

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  // The language the visitor picked in the selector; without a choice, the one of the address (a shared /en/... link,
  // search engines indexing every language), else French. next-international decides from its own cookie, which older
  // visits may have filled with the browser's language: it is overridden here so that guess no longer counts.
  // An address without a language keeps the one of the last address that had one (a link to /auth/signup from an
  // English page stays in English), in a cookie of its own: older visits filled Next-Locale with the browser's guess.
  // The store apps open in the phone's language instead (the owner's decision; the website stays French): it comes
  // before that cookie, which every app opened before this rule filled with "fr".
  const choice = request.cookies.get(LOCALE_CHOICE_COOKIE)?.value;
  const pathLocale = splitLocalePath(pathname).locale;
  const locale = preferredLocale(
    choice ||
      pathLocale ||
      storeAppLocale(request.headers.get("user-agent"), request.headers.get("accept-language")) ||
      request.cookies.get(URL_LOCALE_COOKIE)?.value,
  );
  const rememberUrlLocale = (response: NextResponse) => {
    if (!choice && pathLocale && request.cookies.get(URL_LOCALE_COOKIE)?.value !== pathLocale) {
      response.cookies.set(URL_LOCALE_COOKIE, pathLocale, { path: "/", sameSite: "lax" });
    }
    return response;
  };
  const staleLocaleCookie = request.cookies.get("Next-Locale")?.value !== locale;
  request.cookies.set("Next-Locale", locale);

  if (pathname === "/") {
    // The query goes along: a campaign link to the bare domain keeps its ?ref= or ?utm_source= (the visit's source)
    const response = NextResponse.redirect(new URL(`/${locale}${request.nextUrl.search}`, request.url));
    if (staleLocaleCookie) response.cookies.set("Next-Locale", locale, { sameSite: "strict" });
    return response;
  }

  // Sections reserved to members: a visitor without a session goes to sign-up, and comes back here afterwards
  if (isMembersOnlyPath(pathname) && !getSessionCookie(request) && !isLinkPreviewOfProgram(pathname, request.headers.get("user-agent"))) {
    const signUp = membersSignUpHref(pathLocale ?? locale, pathname + request.nextUrl.search);
    return rememberUrlLocale(NextResponse.redirect(new URL(signUp, request.url)));
  }

  // A page address without a language ("/tools/bag-rounds", the internal links' form) is the page in the visitor's
  // language: opened directly, it moves to its own address ("/fr/tools/bag-rounds"), which search engines index.
  // Served under the bare address, it was a duplicate of the French page that Google took as its canonical. Permanent
  // (301: the same as 308 for GET and HEAD, and followed by every link-preview bot) but never cached: the target
  // depends on the visitor's cookies, and a cached one would loop with the selector's redirect below. Next's router
  // follows it too: its data requests reach the proxy as the page's address (Next strips ".rsc" and the RSC headers).
  // Left as before: other methods (Server Actions), a segment prefetch still in its ".segments/" form, and the store
  // apps, whose WebView shows no address.
  if (
    !pathLocale &&
    (request.method === "GET" || request.method === "HEAD") &&
    !isNextDataPath(pathname) &&
    !storeAppFromUserAgent(request.headers.get("user-agent"))
  ) {
    const response = NextResponse.redirect(new URL(`/${locale}${pathname}${request.nextUrl.search}`, request.url), {
      status: 301,
      headers: { "Cache-Control": "private, no-store" },
    });
    if (staleLocaleCookie) response.cookies.set("Next-Locale", locale, { sameSite: "strict" });
    return response;
  }

  // Normal i18n middleware processing
  const response = rememberUrlLocale(I18nMiddleware(request));

  // The middleware only writes its cookie when it differs from the request's, which was overridden above
  if (staleLocaleCookie) response.cookies.set("Next-Locale", locale, { sameSite: "strict" });

  // Set Content-Language header for SEO
  response.headers.set("Content-Language", locale);

  const searchParams = request.nextUrl.searchParams.toString();
  response.headers.set("searchParams", searchParams);

  if (request.nextUrl.pathname.includes("/dashboard")) {
    const session = getSessionCookie(request);

    if (!session) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|static|_next|\\.well-known|manifest.json|favicon.ico|robots.txt|sw.js|offline.html|apple-touch-icon.png|android-chrome-.*\\.png|sahafit-.*\\.png|images|logo|icons|sitemap.xml|ads.txt).*)",
  ],
};
