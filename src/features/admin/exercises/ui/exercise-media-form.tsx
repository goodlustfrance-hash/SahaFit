"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { updateExerciseMediaAction } from "../actions/exercise-media.action";

interface ExerciseMediaFormProps {
  exercise: { id: string; name: string; nameEn: string | null; slugEn: string | null; fullVideoUrl: string | null; fullVideoImageUrl: string | null };
}

const ERRORS: Record<string, string> = {
  INVALID_VIDEO_URL: "Lien vidéo non reconnu : collez un lien YouTube, ou un lien direct vers un fichier .mp4 ou .webm.",
  INVALID_IMAGE_URL: "Lien image non reconnu : le lien doit se terminer par .gif, .png, .jpg ou .webp.",
  FORBIDDEN: "Réservé à l'administrateur.",
};

export function ExerciseMediaForm({ exercise }: ExerciseMediaFormProps) {
  const router = useRouter();
  const [videoUrl, setVideoUrl] = useState(exercise.fullVideoUrl ?? "");
  const [imageUrl, setImageUrl] = useState(exercise.fullVideoImageUrl ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatus("saving");
    setError(null);
    const result = await updateExerciseMediaAction({ exerciseId: exercise.id, videoUrl, imageUrl }).catch(() => null);
    if (result?.data) {
      setVideoUrl(result.data.fullVideoUrl ?? "");
      setImageUrl(result.data.fullVideoImageUrl ?? "");
      setStatus("saved");
      router.refresh();
    } else {
      setStatus("error");
      setError(ERRORS[result?.serverError ?? ""] ?? "Enregistrement impossible.");
    }
  };

  const isGif = /\.gif(\?.*)?$/i.test(imageUrl);

  return (
    <form className="card bg-base-100 border border-base-300 p-4" onSubmit={handleSubmit}>
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="flex-none">
          {imageUrl ? (
            // Plain img: admin-provided hosts are not all allowed by next/image, and animated GIFs must play as-is
            <img alt="" className="h-28 w-28 rounded-lg bg-black object-cover" src={imageUrl} />
          ) : (
            <div className="flex h-28 w-28 items-center justify-center rounded-lg bg-base-200 text-xs text-base-content/50">Aucun visuel</div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <h3 className="font-bold">{exercise.name}</h3>
            <p className="text-xs text-base-content/60">
              {exercise.nameEn} · {exercise.slugEn}
              {videoUrl && " · vidéo ✓"}
              {imageUrl && (isGif ? " · GIF ✓" : " · photo ✓")}
            </p>
          </div>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Vidéo (lien YouTube ou fichier .mp4)</span>
            <input
              className="input input-bordered input-sm w-full"
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=… ou https://media.saha-fit.com/jab.mp4"
              type="url"
              value={videoUrl}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">GIF ou photo (lien direct vers le fichier)</span>
            <input
              className="input input-bordered input-sm w-full"
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://media.saha-fit.com/jab.gif"
              type="url"
              value={imageUrl}
            />
          </label>
          <div className="flex items-center gap-3">
            <button className="btn btn-primary btn-sm" disabled={status === "saving"} type="submit">
              {status === "saving" ? "Enregistrement…" : "Enregistrer"}
            </button>
            {status === "saved" && <span className="text-sm text-success">Enregistré</span>}
            {status === "error" && <span className="text-sm text-error">{error}</span>}
          </div>
        </div>
      </div>
    </form>
  );
}
