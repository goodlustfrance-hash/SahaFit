/**
 * Pictures hosted by SahaFit: a picture of the site ("/images/…") or of its Vercel Blob store (the admin's media uploads).
 * The only new ones a member or a coach may give their program (its cover, a coach's photo), and the only ones its link
 * preview fetches: any other address would be shown to the members who follow the program without anybody checking it,
 * and fetched by the server for the preview (an address of its own network, a slow host). The store's host is read on
 * the server from its token (blob-store-host.server.ts) and passed in, so this file stays usable in the browser.
 */

import { isReservedBlobUrl } from "@/features/admin/media/model/upload-rules";

// Any origin: only whether the path stays on it once resolved matters
const SITE = "https://site.invalid";

/** A picture file: a page of the site (one in another language would switch the visitor's) or a video is none */
const PICTURE_FILE = /\.(png|jpe?g|webp|gif|avif)$/i;
/** The site's folders of static pictures, which proxy.ts leaves alone (no language cookie) */
const STATIC_PICTURE = /^\/(images|icons)\/|^\/(logo|sahafit-[\w-]+)\.png$/i;

/**
 * A picture of the site's static folders. Never "//host", nor what a browser also reads as another site ("/\host",
 * "/\t/host"), nor a route that answers with something else than a file (the API, the preview itself, Next's image
 * proxy, a page).
 */
export function isSitePath(value: string): boolean {
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  try {
    const url = new URL(value, SITE);
    const path = decodeURIComponent(url.pathname);
    return url.origin === SITE && !url.search && !url.hash && !path.includes("..") && STATIC_PICTURE.test(path) && PICTURE_FILE.test(path);
  } catch {
    return false;
  }
}

/**
 * An https address of a picture of SahaFit's Blob store, `storeHost` (sahafitBlobHost()), without credentials or port,
 * outside the Android app's files. Any other store is anybody's: every Vercel account has its own under
 * *.public.blob.vercel-storage.com.
 */
export function isBlobStoreUrl(value: string, storeHost: string | null): boolean {
  if (!storeHost) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === storeHost &&
      !url.port &&
      !url.username &&
      !url.password &&
      PICTURE_FILE.test(url.pathname) &&
      // The Android app's files (APKs, latest.json), however the path is written ("//android/", "/%61ndroid/")
      !isReservedBlobUrl(value)
    );
  } catch {
    return false;
  }
}

export function isSahaFitImage(value: string, storeHost: string | null): boolean {
  return isSitePath(value) || isBlobStoreUrl(value, storeHost);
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
