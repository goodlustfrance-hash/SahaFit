// middleware.ts
import { createI18nMiddleware } from "next-international/middleware";
import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

import { LOCALE_CHOICE_COOKIE, preferredLocale } from "@/shared/constants/locale-preference";
import { isLinkPreviewOfProgram, isMembersOnlyPath, membersSignUpHref, splitLocalePath } from "@/shared/constants/access";

const I18nMiddleware = createI18nMiddleware({
  locales: ["en", "fr", "es", "zh-CN", "ru", "pt", "ar"],
  defaultLocale: "fr",
  urlMappingStrategy: "rewrite",
  // Never the browser's language: French unless the visitor picked another one (see below)
  resolveLocaleFromRequest: () => "fr",
});

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  // The language the visitor picked in the selector; without a choice, the one of the address (a shared /en/... link,
  // search engines indexing every language), else French. next-international decides from its own cookie, which older
  // visits may have filled with the browser's language: it is overridden here so that guess no longer counts.
  const choice = request.cookies.get(LOCALE_CHOICE_COOKIE)?.value;
  const locale = choice ? preferredLocale(choice) : preferredLocale(splitLocalePath(pathname).locale);
  const staleLocaleCookie = request.cookies.get("Next-Locale")?.value !== locale;
  request.cookies.set("Next-Locale", locale);

  if (pathname === "/") {
    const response = NextResponse.redirect(new URL(`/${locale}`, request.url));
    if (staleLocaleCookie) response.cookies.set("Next-Locale", locale, { sameSite: "strict" });
    return response;
  }

  // Sections reserved to members: a visitor without a session goes to sign-up, and comes back here afterwards
  if (isMembersOnlyPath(pathname) && !getSessionCookie(request) && !isLinkPreviewOfProgram(pathname, request.headers.get("user-agent"))) {
    const signUp = membersSignUpHref(splitLocalePath(pathname).locale ?? locale, pathname + request.nextUrl.search);
    return NextResponse.redirect(new URL(signUp, request.url));
  }

  // Normal i18n middleware processing
  const response = I18nMiddleware(request);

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
    "/((?!api|static|_next|manifest.json|favicon.ico|robots.txt|sw.js|offline.html|apple-touch-icon.png|android-chrome-.*\\.png|sahafit-.*\\.png|images|logo|icons|sitemap.xml|ads.txt).*)",
  ],
};
