"use client";

import { useRef, useState } from "react";
import { useI18n } from "locales/client";

import { removeCoachLogoAction, saveCoachLogoAction } from "../model/coach-logo.action";

import { Button } from "@/components/ui/button";

interface CoachLogoCardProps {
  initialLogo: string | null;
}

type Status = "idle" | "saving" | "saved" | "error";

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
    const formData = new FormData();
    formData.append("logo", file);
    const result = await saveCoachLogoAction(formData);
    if ("error" in result) {
      setStatus("error");
      return;
    }
    setLogo(result.logoUrl);
    setStatus("saved");
  };

  const handleRemove = async () => {
    setStatus("saving");
    const result = await removeCoachLogoAction();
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
