"use client";

import { Smartphone } from "lucide-react";
import { useI18n } from "locales/client";

import { useAndroidWeb, webNoticeKey } from "./android-web";

import { cn } from "@/shared/lib/utils";
import { useIsNativeApp } from "@/shared/lib/native/use-native-app";

/**
 * The limit of the browser, shown before every run: a locked screen or another app in front can stop the GPS of a
 * web page. The generic text is the exact wording validated for the French version; on Android it names Chrome and the
 * black screen (android-web.ts). Not in the store app, whose GPS keeps recording with the screen locked.
 */
export function WebNotice({ className, compact = false }: { className?: string; compact?: boolean }) {
  const t = useI18n();
  const inApp = useIsNativeApp();
  const androidWeb = useAndroidWeb();
  if (inApp) return null;
  return (
    <div
      className={cn(
        "flex gap-3 rounded-2xl border border-amber-400/60 bg-amber-50 p-4 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100",
        compact && "p-3 text-sm",
        className,
      )}
      role="note"
    >
      <Smartphone aria-hidden className="mt-0.5 h-5 w-5 flex-none text-amber-600 dark:text-amber-400" />
      <p className="leading-relaxed">{t(webNoticeKey(androidWeb))}</p>
    </div>
  );
}
