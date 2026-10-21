import { DIRECT_LABEL, normalizeUsageLabel } from "./usage-events";

import { splitLocalePath } from "@/shared/constants/access";

/**
 * Where a visitor of the presentation page comes from, read in the browser after the page is shown (the page itself
 * stays the same for everyone): the source a shared link carries, else the other site that led here, else "direct".
 * Nothing is kept on the device: the source only travels in the sign-up links of the same page (?ref=).
 */

/** The query parameters a shared link carries its source in: SahaFit's own first, then the usual campaign one. */
const SOURCE_PARAMS = ["ref", "utm_source"] as const;

/** The source of the address (?ref= or ?utm_source=), as a stored label; null when it carries none. */
export function linkSource(search: string): string | null {
  const params = new URLSearchParams(search);
  for (const name of SOURCE_PARAMS) {
    const label = normalizeUsageLabel(params.get(name));
    if (label) return label;
  }
  return null;
}

/** "www.google.com" and "google.com" are one source. */
const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");

/** The label of a visit: the link's source, else the host of the other site in the referrer, else "direct". */
export function visitSource({ search, referrer, host }: { search: string; referrer: string; host: string }): string {
  const source = linkSource(search);
  if (source) return source;
  let from: string | null = null;
  try {
    from = referrer ? new URL(referrer).hostname : null;
  } catch {
    from = null;
  }
  // A page of SahaFit itself (a member's own navigation, a reload) is not a source
  if (!from || bareHost(from) === bareHost(host)) return DIRECT_LABEL;
  return normalizeUsageLabel(bareHost(from)) || DIRECT_LABEL;
}

/** The sign-up page, with or without the language in the address. */
export function isSignUpPath(pathname: string): boolean {
  const { section, page } = splitLocalePath(pathname);
  return section === "auth" && page === "signup";
}

/**
 * A sign-up link of the page with the visitor's source added (?ref=), its other parameters kept. Null when there is no
 * source, or when the link leads to another page or another site. `origin` is the page's own (window.location.origin).
 */
export function signUpHrefWithSource(href: string, source: string | null, origin: string): string | null {
  if (!source) return null;
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin || !isSignUpPath(url.pathname)) return null;
  url.searchParams.set("ref", source);
  return `${url.pathname}${url.search}${url.hash}`;
}
