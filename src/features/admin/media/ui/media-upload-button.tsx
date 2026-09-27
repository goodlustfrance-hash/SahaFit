"use client";

import { useRef, useState } from "react";
import { Upload, X } from "lucide-react";

import { ACCEPT_BY_KIND } from "../model/upload-rules";
import { uploadFailureMessage, uploadMedia } from "../lib/upload-media";

import type { MediaFolder, MediaKind } from "../model/upload-rules";
import type { UploadedMedia } from "../lib/upload-media";

interface MediaUploadButtonProps {
  kind: MediaKind;
  folder: MediaFolder;
  label: string;
  disabled?: boolean;
  /** Called with the stored file (the caller shows what happens next, e.g. saving the exercise). */
  onUploaded: (media: UploadedMedia) => void;
}

/** One file from the phone gallery or the computer, sent to the media storage with a progress bar. */
export function MediaUploadButton({ kind, folder, label, disabled = false, onUploaded }: MediaUploadButtonProps) {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const uploading = progress !== null;
  const inactive = disabled || uploading;

  const handleChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset, so picking the same file again after an error fires onChange again
    event.target.value = "";
    if (!file) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setProgress(0);
    let media: UploadedMedia;
    try {
      media = await uploadMedia(file, { folder, expected: kind, signal: controller.signal, onProgress: setProgress });
    } catch (uploadError) {
      setError(uploadFailureMessage(uploadError));
      return;
    } finally {
      abortRef.current = null;
      setProgress(null);
    }
    onUploaded(media);
  };

  return (
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        {/* A label around the input opens the file picker natively on every phone (no scripted click) */}
        <label
          aria-disabled={inactive}
          className={`btn btn-outline btn-sm focus-within:outline focus-within:outline-2 focus-within:outline-primary ${inactive ? "btn-disabled" : ""}`}
        >
          <input accept={ACCEPT_BY_KIND[kind]} className="sr-only" disabled={inactive} onChange={handleChange} type="file" />
          <Upload aria-hidden className="h-4 w-4" />
          {uploading ? `Envoi… ${progress} %` : label}
        </label>
        {uploading && (
          <button className="btn btn-ghost btn-sm" onClick={() => abortRef.current?.abort()} type="button">
            <X aria-hidden className="h-4 w-4" />
            Annuler
          </button>
        )}
      </div>
      {uploading && <progress aria-label="Progression de l'envoi" className="progress progress-primary block w-full max-w-xs" max={100} value={progress} />}
      {error && (
        <p className="break-words text-xs text-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
