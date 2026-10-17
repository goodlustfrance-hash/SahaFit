/**
 * Host of SahaFit's own Vercel Blob store (the admin's media uploads), for sahafit-image.ts. Server only: it reads the
 * store's read-write token, which must never reach the browser.
 */
import { env } from "@/env";

// The store's id, as @vercel/blob reads it from its token (vercel_blob_rw_<store id>_<secret>)
const STORE_ID = /^vercel_blob_rw_([a-z0-9-]+)_/i;

/**
 * <store id>.public.blob.vercel-storage.com, where @vercel/blob puts the store's public files (the addresses the
 * uploads and the media library give), or null while the store is not set up: no Blob address is SahaFit's then.
 */
export function sahafitBlobHost(): string | null {
  const storeId = STORE_ID.exec(env.BLOB_READ_WRITE_TOKEN?.trim() ?? "")?.[1];
  return storeId ? `${storeId.toLowerCase()}.public.blob.vercel-storage.com` : null;
}
