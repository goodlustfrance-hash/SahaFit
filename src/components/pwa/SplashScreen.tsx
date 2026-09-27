"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { useI18n } from "locales/client";

const SPLASH_MS = 3000;
const FADE_MS = 500;

/**
 * /running and /{locale}/running(/...): a reload during a run must show the run controls at once, never a splash.
 * Both spellings are matched so that the server (rewritten path) and the browser (visible path) always agree.
 */
const RUNNING_PATH = /^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?running(?:\/|$)/;

/**
 * /hiit and /{locale}/hiit(/...): a reload, a restore after the system killed the tab, the offline copy or the manifest
 * shortcut must show the recovery card and the timer at once. Same pattern as HIIT_PAGE in public/sw.js; kept local so
 * components/ does not import from features/.
 */
const HIIT_PATH = /^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?hiit(?:\/|$)/;

export function isSplashFreePath(pathname: string | null): boolean {
  return pathname !== null && (RUNNING_PATH.test(pathname) || HIIT_PATH.test(pathname));
}

/**
 * Full-screen brand splash shown on every full page load, then faded out (except on the running and HIIT pages).
 * Rendered on the server too, so it is visible from the very first paint.
 */
export function SplashScreen() {
  const t = useI18n();
  const pathname = usePathname();
  const skipped = isSplashFreePath(pathname);
  const [phase, setPhase] = useState<"visible" | "fading" | "hidden">("visible");

  useEffect(() => {
    const fade = window.setTimeout(() => setPhase("fading"), SPLASH_MS);
    const hide = window.setTimeout(() => setPhase("hidden"), SPLASH_MS + FADE_MS);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(hide);
    };
  }, []);

  if (phase === "hidden" || skipped) return null;

  return (
    <div
      aria-busy="true"
      aria-label="SahaFit"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0f0f10] px-8 text-center transition-opacity duration-500 ${
        phase === "fading" ? "opacity-0" : "opacity-100"
      }`}
      role="status"
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(245,158,11,0.18),transparent_60%)]" />
      <Image
        alt="SahaFit"
        className="relative w-[64vw] max-w-[340px] animate-[splash-pop_900ms_ease-out] drop-shadow-[0_12px_40px_rgba(245,158,11,0.25)] sm:w-[40vw]"
        height={884}
        priority
        src="/sahafit-logo-splash.png"
        width={1024}
      />
      <p className="relative mt-6 max-w-sm text-base font-medium text-amber-100/90 sm:text-lg">{t("splash.tagline")}</p>
      <div className="relative mt-8 h-1 w-40 overflow-hidden rounded-full bg-white/10">
        <div className="h-full animate-[splash-progress_3s_linear_forwards] rounded-full bg-gradient-to-r from-[#f59e0b] to-[#fbbf24]" />
      </div>
    </div>
  );
}
