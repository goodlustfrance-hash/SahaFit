/**
 * What the administrator may upload to the Vercel Blob store. The same rules run twice: in the browser before sending
 * (a clear French message, no wasted upload) and in app/api/admin/upload/route.ts before the upload token is issued
 * (the check that counts). Pure module (no React, no SDK): tested with vitest.
 */

export const MEDIA_FOLDERS = ["exercises", "library"] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number];

export type MediaKind = "image" | "video";

const MEGABYTE = 1024 * 1024;

/** Photos stay light for phones; 200 MB is a few minutes of 1080p, far more than an exercise demo needs. */
export const MAX_UPLOAD_BYTES: Record<MediaKind, number> = { image: 20 * MEGABYTE, video: 200 * MEGABYTE };

/** Extension -> content type. The extension stays in the blob URL, which is what the exercise form and players check. */
const CONTENT_TYPES = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
} as const;

type MediaExtension = keyof typeof CONTENT_TYPES;

/** For files picked without an extension (some Android galleries): the extension their content type calls for. */
const EXTENSION_BY_CONTENT_TYPE: Record<string, MediaExtension> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

/** `accept` attribute of the file inputs (mime types, so phones open their photo or video gallery). */
export const ACCEPT_BY_KIND: Record<MediaKind, string> = {
  image: "image/jpeg,image/png,image/webp,image/gif,image/avif",
  video: "video/mp4,video/webm,video/quicktime",
};
export const ACCEPT_ANY_MEDIA = `${ACCEPT_BY_KIND.image},${ACCEPT_BY_KIND.video}`;

const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

function isMediaExtension(value: string): value is MediaExtension {
  return hasOwn(CONTENT_TYPES, value);
}

/** Lower-case extension of a file name or pathname, without the dot; "" when there is none. */
export function extensionOf(name: string): string {
  const base = baseNameOf(name);
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
}

function baseNameOf(name: string): string {
  return name.slice(Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\")) + 1);
}

function kindOfContentType(contentType: string): MediaKind {
  return contentType.startsWith("video/") ? "video" : "image";
}

/** "image", "video", or null for anything else, from the extension (the list of blobs carries no content type). */
export function mediaKindOf(nameOrPathname: string): MediaKind | null {
  const extension = extensionOf(nameOrPathname.split(/[?#]/)[0]);
  return isMediaExtension(extension) ? kindOfContentType(CONTENT_TYPES[extension]) : null;
}

/** URL-safe name from what the phone or computer called the file: "Jab du bras avant (2).MOV" -> "jab-du-bras-avant-2". */
export function slugifyFileName(fileName: string): string {
  const base = baseNameOf(fileName).replace(/\.[^.]*$/, "");
  const slug = base
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return slug || "media";
}

export type UploadRuleError = "EMPTY_FILE" | "UNSUPPORTED_TYPE" | "WRONG_KIND" | "TOO_LARGE";

export type UploadPlan =
  | { ok: true; pathname: string; kind: MediaKind; contentType: string }
  | { ok: false; error: UploadRuleError; kind: MediaKind | null };

/**
 * Where a picked file goes in the store and with which content type, or why it cannot go. `expected` is the kind the
 * button asked for (a photo picked on the video button is refused here, not after a long upload).
 */
export function planUpload(file: { name: string; type: string; size: number }, folder: MediaFolder, expected?: MediaKind): UploadPlan {
  const fromName = extensionOf(file.name);
  const extension: MediaExtension | undefined = isMediaExtension(fromName) ? fromName : EXTENSION_BY_CONTENT_TYPE[file.type.toLowerCase()];
  if (!extension) return { ok: false, error: "UNSUPPORTED_TYPE", kind: null };

  const contentType = CONTENT_TYPES[extension];
  const kind = kindOfContentType(contentType);
  if (expected && kind !== expected) return { ok: false, error: "WRONG_KIND", kind };
  if (file.size <= 0) return { ok: false, error: "EMPTY_FILE", kind };
  if (file.size > MAX_UPLOAD_BYTES[kind]) return { ok: false, error: "TOO_LARGE", kind };

  return { ok: true, pathname: `${folder}/${slugifyFileName(file.name)}.${extension}`, kind, contentType };
}

const PATHNAME = new RegExp(`^(${MEDIA_FOLDERS.join("|")})/([a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?)\\.([a-z0-9]{2,4})$`);

export interface UploadTokenRules {
  folder: MediaFolder;
  kind: MediaKind;
  allowedContentTypes: string[];
  maximumSizeInBytes: number;
}

/**
 * Server side: the token constraints for a pathname sent by the browser, or null when the pathname is not one that
 * planUpload() builds (unknown folder, nested path, "..", odd characters, unsupported extension).
 */
export function uploadTokenRules(pathname: string): UploadTokenRules | null {
  const match = PATHNAME.exec(pathname);
  if (!match || !isMediaExtension(match[3])) return null;
  const contentType = CONTENT_TYPES[match[3]];
  const kind = kindOfContentType(contentType);
  // One content type per token: a ".mp4" pathname cannot carry an HTML page served from the store
  return { folder: match[1] as MediaFolder, kind, allowedContentTypes: [contentType], maximumSizeInBytes: MAX_UPLOAD_BYTES[kind] };
}

/** An https URL of a Vercel Blob store (what the library may delete); anything else is refused before calling the SDK. */
export function isVercelBlobUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.endsWith(".blob.vercel-storage.com") && url.pathname.length > 1;
  } catch {
    return false;
  }
}

/**
 * The Android app's files share the store: its APKs and android/latest.json (scripts/publish-android-apk.mjs), which
 * saha-fit.com/android and the app's update check read. The library never lists nor deletes them (one click would
 * take the download away from every member).
 */
const RESERVED_FOLDER = "android/";

/** A stored pathname of the Android app's files, as list() gives it ("android/latest.json"). */
export function isReservedPathname(pathname: string): boolean {
  return pathname.replace(/^\/+/, "").startsWith(RESERVED_FOLDER);
}

/**
 * An address of a file of the Android app in the store ("/android/…", also written "//android/…" or "/%61ndroid/…"),
 * refused by the library's delete; so is an address that cannot be read (refused rather than guessed).
 */
export function isReservedBlobUrl(value: string): boolean {
  try {
    return isReservedPathname(decodeURIComponent(new URL(value).pathname));
  } catch {
    return true;
  }
}

/** Folder of a stored pathname ("exercises", "library"), or null for a blob put there by something else. */
export function folderOf(pathname: string): MediaFolder | null {
  const folder = pathname.split("/")[0];
  return (MEDIA_FOLDERS as readonly string[]).includes(folder) ? (folder as MediaFolder) : null;
}

/** File name shown in the library: no folder, no random suffix added by Blob ("jab-3Fq…x9.mp4" -> "jab.mp4"). */
export function displayNameOf(pathname: string): string {
  const base = baseNameOf(pathname);
  return base.replace(/-[A-Za-z0-9]{20,}(\.[A-Za-z0-9]+)$/, "$1");
}

const PHOTO_DOWNSCALE_FROM_BYTES = 2 * MEGABYTE;
export const PHOTO_MAX_SIDE = 1600;

/** Big camera photos (JPEG, PNG) are shrunk in the browser first; GIFs would lose their animation, videos are left alone. */
export function shouldDownscalePhoto(file: { type: string; size: number }): boolean {
  return (file.type === "image/jpeg" || file.type === "image/png") && file.size > PHOTO_DOWNSCALE_FROM_BYTES;
}

/** Size that fits in a maxSide x maxSide box, keeping the ratio; never enlarges. */
export function fitWithin(width: number, height: number, maxSide: number = PHOTO_MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const SIZE_FORMAT = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** "850 o", "12,4 Ko", "3,2 Mo" (French units, as the admin reads them). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  const units = ["o", "Ko", "Mo", "Go"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${SIZE_FORMAT.format(value)} ${units[unit]}`;
}
