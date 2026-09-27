/**
 * Browser upload of an admin file to Vercel Blob: checks it with the shared rules, shrinks big photos, then sends it
 * straight to the store with a token from /api/admin/upload. Errors come out as MediaUploadError with a French message.
 */
import { upload } from "@vercel/blob/client";

import { planUpload, shouldDownscalePhoto } from "../model/upload-rules";
import { uploadErrorCodeOf, uploadErrorMessage } from "../model/upload-errors";
import { downscalePhoto } from "./downscale-photo";

import type { MediaFolder, MediaKind } from "../model/upload-rules";
import type { UploadErrorCode } from "../model/upload-errors";

const HANDLE_UPLOAD_URL = "/api/admin/upload";
// Big videos go in parallel parts with retries: a phone connection that drops for a second does not restart everything
const MULTIPART_FROM_BYTES = 25 * 1024 * 1024;

export class MediaUploadError extends Error {
  code: UploadErrorCode;

  constructor(code: UploadErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface UploadedMedia {
  url: string;
  pathname: string;
  kind: MediaKind;
  /** Bytes actually stored (after shrinking a photo). */
  size: number;
}

export interface UploadMediaOptions {
  folder: MediaFolder;
  /** Kind the button asked for; another kind is refused before anything is sent. */
  expected?: MediaKind;
  /** Upload progress, 0 to 100. */
  onProgress?: (percentage: number) => void;
  signal?: AbortSignal;
}

export async function uploadMedia(file: File, options: UploadMediaOptions): Promise<UploadedMedia> {
  const { folder, expected, onProgress, signal } = options;

  // Type first: a too large photo may still pass once shrunk, a wrong type never will
  const first = planUpload(file, folder, expected);
  if (!first.ok && first.error !== "TOO_LARGE") throw new MediaUploadError(first.error, uploadErrorMessage(first.error, first.kind ?? expected));

  const body = shouldDownscalePhoto(file) ? await downscalePhoto(file) : file;
  const plan = body === file ? first : planUpload(body, folder, expected);
  if (!plan.ok) throw new MediaUploadError(plan.error, uploadErrorMessage(plan.error, plan.kind ?? expected));

  onProgress?.(0);
  try {
    const blob = await upload(plan.pathname, body, {
      access: "public",
      handleUploadUrl: HANDLE_UPLOAD_URL,
      // Sent explicitly: the token only accepts the content type of the extension
      contentType: plan.contentType,
      multipart: body.size > MULTIPART_FROM_BYTES,
      abortSignal: signal,
      onUploadProgress: ({ percentage }) => onProgress?.(Math.round(percentage)),
    });
    return { url: blob.url, pathname: blob.pathname, kind: plan.kind, size: body.size };
  } catch (error) {
    const code = signal?.aborted ? "ABORTED" : uploadErrorCodeOf(error);
    if (code === "UNKNOWN") console.error("Media upload failed", error);
    throw new MediaUploadError(code, uploadErrorMessage(code, plan.kind));
  }
}

/** French message of anything uploadMedia() threw. */
export function uploadFailureMessage(error: unknown): string {
  return error instanceof MediaUploadError ? error.message : uploadErrorMessage("UNKNOWN");
}
