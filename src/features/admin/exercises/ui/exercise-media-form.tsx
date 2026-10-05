"use client";

import { toast } from "sonner";
import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { updateExerciseMediaAction } from "../actions/exercise-media.action";

import { youtubeThumbnailUrl } from "@/shared/lib/youtube";
import { VIDEO_PROVIDER_NAMES, videoAddressOf, videoEmbedOf } from "@/shared/lib/video-embed";
import { MediaUploadButton } from "@/features/admin/media/ui/media-upload-button";
import { VideoLinkHelp } from "@/entities/exercise/ui/video-link-help";

interface ExerciseMediaFormProps {
  exercise: {
    id: string;
    name: string;
    nameEn: string | null;
    slugEn: string | null;
    fullVideoUrl: string | null;
    fullVideoImageUrl: string | null;
  };
  /** False when the media storage (Vercel Blob) is not set up: the import buttons stay visible but disabled. */
  storageConfigured: boolean;
}

const ERRORS: Record<string, string> = {
  INVALID_VIDEO_URL:
    "Vidéo non reconnue : colle un lien ou un code iframe de YouTube, Adilo, Vimeo, Bunny Stream, Wistia, Loom, Dailymotion, Google Drive ou Streamable, ou un lien vers un fichier .mp4.",
  INVALID_IMAGE_URL: "Lien image non reconnu : le lien doit se terminer par .gif, .png, .jpg ou .webp.",
  FORBIDDEN: "Réservé à l'administrateur.",
};

const DIRECT_VIDEO = /^https?:\/\/.+\.(mp4|webm|mov)(\?.*)?$/i;

export function ExerciseMediaForm({ exercise, storageConfigured }: ExerciseMediaFormProps) {
  const router = useRouter();
  const fieldId = useId();
  const [videoUrl, setVideoUrl] = useState(exercise.fullVideoUrl ?? "");
  const [imageUrl, setImageUrl] = useState(exercise.fullVideoImageUrl ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [savedMessage, setSavedMessage] = useState("Enregistré");
  const [error, setError] = useState<string | null>(null);
  // Latest field values, read when an upload started earlier finishes (the other field may have changed meanwhile)
  const fields = useRef({ videoUrl, imageUrl });
  fields.current = { videoUrl, imageUrl };

  const save = async (nextVideoUrl: string, nextImageUrl: string, successMessage: string, announce = false) => {
    setStatus("saving");
    setError(null);
    const input = { exerciseId: exercise.id, videoUrl: nextVideoUrl, imageUrl: nextImageUrl };
    const result = await updateExerciseMediaAction(input).catch(() => null);
    if (result?.data) {
      setVideoUrl(result.data.fullVideoUrl ?? "");
      setImageUrl(result.data.fullVideoImageUrl ?? "");
      setSavedMessage(successMessage);
      setStatus("saved");
      // Also as a toast: under the "Sans vidéo" / "Sans photo" filters the refreshed list no longer shows this card
      if (announce) toast.success(`${exercise.name} : ${successMessage.toLowerCase()}`);
      router.refresh();
    } else {
      setStatus("error");
      setError(ERRORS[result?.serverError ?? ""] ?? "Enregistrement impossible.");
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await save(videoUrl, imageUrl, "Enregistré");
  };

  // An imported file is saved at once: the admin sees it applied, and no stored file is left unused by a forgotten click
  const handleVideoUploaded = ({ url }: { url: string }) => {
    setVideoUrl(url);
    void save(url, fields.current.imageUrl, "Vidéo importée et enregistrée", true);
  };
  const handleImageUploaded = ({ url }: { url: string }) => {
    setImageUrl(url);
    void save(fields.current.videoUrl, url, "Visuel importé et enregistré", true);
  };

  const isGif = /\.gif(\?.*)?$/i.test(imageUrl);
  const isDirectVideo = DIRECT_VIDEO.test(videoUrl);
  // A YouTube video is a visual too: its preview image is what the members see when the exercise has no photo
  const youtubePreview = isDirectVideo ? null : youtubeThumbnailUrl(videoUrl);
  // Adilo, Vimeo… have no preview image here: the box names the host (the video plays in the exercise sheet)
  const frame = youtubePreview || isDirectVideo ? null : videoEmbedOf(videoAddressOf(videoUrl));

  return (
    <form className="card min-w-0 border border-base-300 bg-base-100 p-3 sm:p-4" onSubmit={handleSubmit}>
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row">
        <div className="flex-none">
          {imageUrl ? (
            // Plain img: admin-provided hosts are not all allowed by next/image, and animated GIFs must play as-is
            <img alt="" className="h-28 w-28 rounded-lg bg-black object-cover" src={imageUrl} />
          ) : isDirectVideo ? (
            // "#t=0.1": iPhones show the first frame instead of a black box
            <video className="h-28 w-28 rounded-lg bg-black object-cover" muted playsInline preload="metadata" src={`${videoUrl}#t=0.1`} />
          ) : youtubePreview ? (
            <div className="relative h-28 w-28 overflow-hidden rounded-lg bg-black">
              <img alt="" className="h-full w-full object-cover" src={youtubePreview} />
              <span className="absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-center text-[10px] font-semibold text-white">Aperçu YouTube</span>
            </div>
          ) : frame?.kind === "frame" ? (
            <div className="flex h-28 w-28 flex-col items-center justify-center gap-1 rounded-lg bg-black px-2 text-center text-xs font-semibold text-white">
              <span aria-hidden className="text-2xl">▶</span>
              Vidéo {VIDEO_PROVIDER_NAMES[frame.provider]}
            </div>
          ) : (
            <div className="flex h-28 w-28 items-center justify-center rounded-lg bg-base-200 text-xs text-base-content/50">Aucun visuel</div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="min-w-0">
            <h3 className="break-words font-bold">{exercise.name}</h3>
            <p className="break-words text-xs text-base-content/60">
              {exercise.nameEn} · {exercise.slugEn}
              {videoUrl && " · vidéo ✓"}
              {imageUrl && (isGif ? " · GIF ✓" : " · photo ✓")}
            </p>
          </div>
          <div className="space-y-1.5 text-sm">
            <label className="block font-medium" htmlFor={`${fieldId}-video`}>
              Vidéo (lien ou code iframe : YouTube, Adilo, Vimeo… ou fichier .mp4)
            </label>
            {/* A textarea: an iframe code is long; only its address is kept when saving */}
            <textarea
              className="textarea textarea-bordered textarea-sm w-full min-w-0 font-mono text-xs placeholder:font-sans placeholder:italic placeholder:text-base-content/35"
              id={`${fieldId}-video`}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="Exemple : https://adilo.bigcommand.com/watch/… ou <iframe src=…></iframe>"
              rows={2}
              value={videoUrl}
            />
            <VideoLinkHelp />
            <MediaUploadButton
              disabled={!storageConfigured}
              folder="exercises"
              kind="video"
              label="Importer une vidéo"
              onUploaded={handleVideoUploaded}
            />
          </div>
          <div className="space-y-1.5 text-sm">
            <label className="block font-medium" htmlFor={`${fieldId}-image`}>
              GIF ou photo (lien direct vers le fichier)
            </label>
            <input
              className="input input-bordered input-sm w-full min-w-0 placeholder:italic placeholder:text-base-content/35"
              id={`${fieldId}-image`}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="Exemple : https://…/jab.gif (vide = aperçu de la vidéo)"
              type="url"
              value={imageUrl}
            />
            <MediaUploadButton
              disabled={!storageConfigured}
              folder="exercises"
              kind="image"
              label="Importer une photo / un GIF"
              onUploaded={handleImageUploaded}
            />
          </div>
          {!storageConfigured && (
            <p className="text-xs text-base-content/60">
              Import de fichiers désactivé : le stockage n&apos;est pas encore configuré (voir{" "}
              <Link className="link text-xs" href="/admin/media">
                Médiathèque
              </Link>
              ).
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <button className="btn btn-primary btn-sm" disabled={status === "saving"} type="submit">
              {status === "saving" ? "Enregistrement…" : "Enregistrer"}
            </button>
            {status === "saved" && <span className="text-sm text-success">{savedMessage}</span>}
            {status === "error" && <span className="min-w-0 break-words text-sm text-error">{error}</span>}
          </div>
        </div>
      </div>
    </form>
  );
}
