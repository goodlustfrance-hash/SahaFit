import { locales } from "locales/types";

/**
 * A path of the site in the reader's language. A path written without one ("/programs/x", an announcement's
 * "/pilates") would otherwise open in the language of the browser's cookie, or in French from a mail app or a fresh
 * browser. A path that already starts with a language is left as is; anything that is not a path of the site leads to
 * the home page.
 */
export function localizedPath(locale: string, path: string, available: readonly string[] = locales): string {
  if (!path.startsWith("/") || path.startsWith("//")) return `/${locale}`;
  const first = path.split(/[/?#]/)[1] ?? "";
  return available.includes(first) ? path : `/${locale}${path === "/" ? "" : path}`;
}
