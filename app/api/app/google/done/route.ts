import { NextResponse, type NextRequest } from "next/server";

import {
  clearedStartCookie,
  createHandoff,
  isFreshSession,
  isSessionCookie,
  startCookieName,
  startedInThisBrowser,
} from "@/features/auth/server/app-google-handoff.server";
import { auth } from "@/features/auth/lib/better-auth";
import { APP_RETURN_URL, isHandoffToken } from "@/features/auth/lib/app-google-handoff";

export const dynamic = "force-dynamic";

const TEXTS: Record<string, { title: string; button: string; failed: string }> = {
  fr: { title: "Retour à SahaFit…", button: "Ouvrir SahaFit", failed: "La connexion avec Google n'a pas abouti." },
  en: { title: "Back to SahaFit…", button: "Open SahaFit", failed: "Google sign-in did not go through." },
  es: { title: "Volviendo a SahaFit…", button: "Abrir SahaFit", failed: "El inicio de sesión con Google no se completó." },
  pt: { title: "A voltar ao SahaFit…", button: "Abrir o SahaFit", failed: "O início de sessão com o Google não foi concluído." },
  ru: { title: "Возвращаемся в SahaFit…", button: "Открыть SahaFit", failed: "Вход через Google не завершён." },
  zh: { title: "正在返回 SahaFit…", button: "打开 SahaFit", failed: "Google 登录未完成。" },
  ar: { title: "العودة إلى SahaFit…", button: "فتح SahaFit", failed: "لم يكتمل تسجيل الدخول عبر Google." },
};

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The page shown in the Chrome tab: it opens the app at once, with a button if the phone asks for a tap. */
function returnPage(appUrl: string, acceptLanguage: string | null, failed: boolean): NextResponse {
  const lang = (acceptLanguage ?? "").split(/[-,;]/)[0].toLowerCase();
  const texts = TEXTS[lang] ?? TEXTS.fr;
  const href = escapeHtml(appUrl);
  const html = `<!doctype html>
<html lang="${lang in TEXTS ? lang : "fr"}" dir="${lang === "ar" ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>SahaFit</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #111; color: #f5f5f5;
         font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; text-align: center; padding: 24px; box-sizing: border-box; }
  h1 { font-size: 1.4rem; margin: 0 0 8px; }
  p { color: #fca5a5; margin: 0 0 20px; }
  a { display: inline-block; margin-top: 16px; padding: 14px 28px; border-radius: 999px; background: #f59e0b; color: #1c1917;
      font-weight: 700; text-decoration: none; }
</style>
</head>
<body>
<main>
  <h1>${escapeHtml(texts.title)}</h1>
  ${failed ? `<p>${escapeHtml(texts.failed)}</p>` : ""}
  <a href="${href}">${escapeHtml(texts.button)}</a>
</main>
<script>location.replace(${JSON.stringify(appUrl)});</script>
</body>
</html>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

/**
 * GET /api/app/google/done — end of the store app's Google sign-in, in the Chrome tab (see app-google-handoff.ts):
 * better-auth has just signed the member in there; their session cookie is kept under a one-time token and the app is
 * opened with it. Errors (sign-in refused, no session) open the app too, so the member is never stuck in the tab.
 *
 * Only for the sign-in this tab started: start's cookie of the same challenge must come back (taken once, whatever the
 * outcome), and the session must be the one Google's answer has just made. Without them, a link to done opened in any
 * browser signed in to the site would hand that member's session to whoever chose the challenge.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const challenge = params.get("challenge");
  const acceptLanguage = request.headers.get("accept-language");
  const secure = request.nextUrl.protocol === "https:";
  const started = request.cookies.get(startCookieName(secure))?.value;
  const answer = (appUrl: string, failed: boolean) => {
    const response = returnPage(appUrl, acceptLanguage, failed);
    if (started !== undefined) {
      const cleared = clearedStartCookie(secure);
      response.cookies.set(cleared.name, cleared.value, cleared.options);
    }
    return response;
  };
  const fail = (reason: string) => answer(`${APP_RETURN_URL}?error=${encodeURIComponent(reason)}`, true);

  if (params.has("error")) return fail(params.get("error") || "google");
  if (!isHandoffToken(challenge)) return fail("bad_request");
  if (!startedInThisBrowser(started, challenge)) return fail("not_started_here");

  const session = await auth.api.getSession({ headers: request.headers }).catch(() => null);
  const cookies = request.cookies
    .getAll()
    .filter((cookie) => isSessionCookie(cookie.name))
    .map(({ name, value }) => ({ name, value }));
  if (!session?.session || !cookies.some((cookie) => cookie.name.endsWith("session_token"))) return fail("no_session");
  if (!isFreshSession(session.session.createdAt)) return fail("stale_session");

  const token = await createHandoff({ challenge, cookies, sessionExpiresAt: new Date(session.session.expiresAt) });
  return answer(`${APP_RETURN_URL}?token=${token}`, false);
}
