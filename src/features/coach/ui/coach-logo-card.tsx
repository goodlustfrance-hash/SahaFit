"use client";

import { useRef, useState } from "react";
import { useI18n } from "locales/client";

import { removeCoachLogoAction, saveCoachLogoAction } from "../model/coach-logo.action";

import { Button } from "@/components/ui/button";

interface CoachLogoCardProps {
  initialLogo: string | null;
}

type Status = "idle" | "saving" | "saved" | "error";

/** Server Actions take 1 MB at most: a bigger picture is first made smaller here (the server keeps 256 px anyway). */
const MAX_UPLOAD_BYTES = 900 * 1024;

async function uploadable(file: File): Promise<Blob> {
  if (file.size <= MAX_UPLOAD_BYTES) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  context?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
  // Safari cannot write WebP (it gives a PNG back): the PNG when it is small enough, which keeps a transparent logo
  // transparent; else JPEG, on white (JPEG has no transparency: it would turn black)
  let blob = await encode("image/webp");
  if (blob?.type !== "image/webp" && (!blob || blob.size > MAX_UPLOAD_BYTES)) {
    if (context) {
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    blob = await encode("image/jpeg");
  }
  bitmap.close();
  if (!blob || blob.size > MAX_UPLOAD_BYTES) throw new Error("TOO_LARGE");
  return blob;
}

/** Lets a coach upload (or remove) the logo shown on the programs they send to clients. */
export function CoachLogoCard({ initialLogo }: CoachLogoCardProps) {
  const t = useI18n();
  const [logo, setLogo] = useState(initialLogo);
  const [status, setStatus] = useState<Status>("idle");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setStatus("saving");
    // A failed upload (picture too big, network) shows the error instead of staying on "saving"
    const result = await uploadable(file)
      .then((picture) => {
        const formData = new FormData();
        formData.append("logo", picture, file.name);
        return saveCoachLogoAction(formData);
      })
      .catch(() => ({ error: "SAVE_FAILED" as const }));
    if ("error" in result) {
      setStatus("error");
      return;
    }
    setLogo(result.logoUrl);
    setStatus("saved");
  };

  const handleRemove = async () => {
    setStatus("saving");
    const result = await removeCoachLogoAction().catch(() => ({ error: "SAVE_FAILED" as const }));
    if ("error" in result) {
      setStatus("error");
      return;
    }
    setLogo(result.logoUrl);
    setStatus("saved");
  };

  return (
    <div className="flex items-start gap-4 rounded-2xl border border-amber-300/60 bg-amber-50 p-4 dark:border-amber-700/40 dark:bg-amber-900/10">
      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-300/60 bg-white">
        {logo ? (
          <img alt={t("coach_tools.logo")} className="h-full w-full object-contain" src={logo} />
        ) : (
          <span className="text-center text-[10px] text-slate-400">{t("coach_tools.logo")}</span>
        )}
      </div>
      <div className="flex-1">
        <p className="text-sm text-slate-600 dark:text-slate-400">{t("coach_tools.logo_hint")}</p>
        <div className="mt-2 flex items-center gap-3">
          <Button disabled={status === "saving"} onClick={() => inputRef.current?.click()} size="small" type="button" variant="outline">
            {t("coach_tools.upload")}
          </Button>
          <input
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleFileChange}
            ref={inputRef}
            type="file"
          />
          {logo && (
            <button
              className="text-sm font-semibold text-red-600 underline disabled:opacity-30"
              disabled={status === "saving"}
              onClick={handleRemove}
              type="button"
            >
              {t("coach_tools.remove")}
            </button>
          )}
        </div>
        {status === "saved" && <p className="mt-2 text-sm text-green-600">{t("coach_tools.saved")}</p>}
        {status === "error" && <p className="mt-2 text-sm text-red-600">{t("coach_tools.error")}</p>}
      </div>
    </div>
  );
}
