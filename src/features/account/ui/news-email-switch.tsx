"use client";

import { useId, useState } from "react";
import { Mail } from "lucide-react";
import { useI18n } from "locales/client";

import { setNewsEmailOptInAction } from "@/features/announcements/model/news-email-opt-in.action";
import { Switch } from "@/components/ui/switch";

/**
 * "Recevoir les nouveautés par e-mail" on the profile: off until the member turns it on. The switch moves at once and
 * comes back if the setting could not be saved, so what it shows is always what is stored.
 */
export function NewsEmailSwitch({ initialOptIn }: { initialOptIn: boolean }) {
  const t = useI18n();
  const id = useId();
  const [optIn, setOptIn] = useState(initialOptIn);
  const [phase, setPhase] = useState<"idle" | "saving" | "error">("idle");

  const change = async (next: boolean) => {
    setOptIn(next);
    setPhase("saving");
    const response = await setNewsEmailOptInAction({ optIn: next }).catch(() => null);
    if (!response?.data) {
      setOptIn(!next);
      setPhase("error");
      return;
    }
    setOptIn(response.data.optIn);
    setPhase("idle");
  };

  return (
    <div className="flex items-start gap-3">
      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
        <Mail aria-hidden className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <label className="block cursor-pointer font-bold text-slate-900 dark:text-white" htmlFor={id}>
          {t("account.news_email.label")}
        </label>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300" id={`${id}-hint`}>
          {t("account.news_email.hint")}
        </p>
        {phase === "error" && (
          <p className="mt-1 text-sm font-semibold text-red-600" role="alert">
            {t("account.news_email.error")}
          </p>
        )}
      </div>
      {/* A larger touch area around the small switch (phones) */}
      <span className="flex min-h-10 min-w-10 flex-none items-center justify-center">
        <Switch
          aria-describedby={`${id}-hint`}
          checked={optIn}
          color="info"
          disabled={phase === "saving"}
          id={id}
          onCheckedChange={change}
        />
      </span>
    </div>
  );
}
