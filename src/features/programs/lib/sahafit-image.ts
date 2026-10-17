/**
 * Pictures hosted by SahaFit: a file of the site ("/images/…") or of its Vercel Blob store (the admin's media uploads).
 * The only new ones a member or a coach may give their program (its cover, a coach's photo), and the only ones its link
 * preview fetches: any other address would be shown to the members who follow the program without anybody checking it,
 * and fetched by the server for the preview (an address of its own network, a slow host).
 */

// One store: <store id>.public.blob.vercel-storage.com, never a look-alike (as android-app/model/latest-release.ts)
const BLOB_HOST = /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i;
// Any origin: only whether the path stays on it once resolved matters
const SITE = "https://site.invalid";

/**
 * A file of the site. Never "//host", nor what a browser also reads as another site ("/\host", "/\t/host"), nor a
 * route that answers with something else than a file (the API, the preview itself, Next's image proxy).
 */
export function isSitePath(value: string): boolean {
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  try {
    const url = new URL(value, SITE);
    return url.origin === SITE && !url.search && !url.hash && !/^\/(api|_next)(\/|$)/i.test(decodeURIComponent(url.pathname));
  } catch {
    return false;
  }
}

/** An https address of a file of a Vercel Blob store, without credentials or port. */
export function isBlobStoreUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" && BLOB_HOST.test(url.hostname) && !url.port && !url.username && !url.password && url.pathname.length > 1
    );
  } catch {
    return false;
  }
}

export function isSahaFitImage(value: string): boolean {
  return isSitePath(value) || isBlobStoreUrl(value);
}

/**
 * Returned (not thrown: the message of an error thrown by a server function does not reach the browser in production)
 * by a program save refused because of a picture; the editor shows programImagesText("not_hosted").
 */
export const IMAGE_NOT_HOSTED_REJECTION = { rejected: "IMAGE_NOT_HOSTED" } as const;
export type ImageNotHostedRejection = typeof IMAGE_NOT_HOSTED_REJECTION;

export function isImageNotHostedRejection(value: unknown): value is ImageNotHostedRejection {
  return typeof value === "object" && value !== null && (value as { rejected?: unknown }).rejected === IMAGE_NOT_HOSTED_REJECTION.rejected;
}
