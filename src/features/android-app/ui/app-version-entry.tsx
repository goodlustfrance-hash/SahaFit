"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Smartphone } from "lucide-react";
import { useCurrentLocale } from "locales/client";

import { versionLabel } from "../model/latest-release";
import { androidUpdateTexts } from "../i18n/android-update-texts";
import { installedAppVersion } from "./update-check.local";

import { cn } from "@/shared/lib/utils";
import { paths } from "@/shared/constants/paths";

const row =
  "mt-4 flex min-h-14 min-w-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-white";

/**
 * "Version de l'app · 1.2.0 (7) — Vérifier les mises à jour" on the profile of the Android app: the only way there to
 * saha-fit.com/android, whose in-app panel shows the installed version and checks for a newer one (the app hides the
 * site's other links to that page). Loaded by AndroidAppVersionEntry, inside the Android app only.
 * `updateCheck` false: the Galaxy Store build, updated by its store only (Samsung rules 1.1.8 and 3.2.2), whose
 * saha-fit.com/android sends it home: the same row with the version alone, without the link nor "Vérifier…".
 */
export function AppVersionEntry({ updateCheck = true }: { updateCheck?: boolean }) {
  const locale = useCurrentLocale();
  const t = androidUpdateTexts(locale);
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    installedAppVersion()
      .then(({ name, code }) => {
        if (!cancelled) setVersion(code ? versionLabel(name, code) : name || null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const content = (
    <>
      <span aria-hidden className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-amber-400/15 text-amber-600 dark:text-amber-300">
        <Smartphone className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1 break-words">
        <span className="block font-bold">
          {t.app_version}
          {version && (
            <>
              {" · "}
              <bdi className="font-mono text-sm font-semibold">{version}</bdi>
            </>
          )}
        </span>
        {updateCheck && <span className="block text-sm text-amber-700 dark:text-amber-300">{t.check_button}</span>}
      </span>
    </>
  );

  if (!updateCheck) return <div className={row}>{content}</div>;

  return (
    <Link className={cn(row, "!no-underline transition hover:border-amber-400")} href={`/${locale}${paths.androidApp}`}>
      {content}
      <ChevronRight aria-hidden className="h-5 w-5 flex-none text-slate-400 rtl:rotate-180" />
    </Link>
  );
}
