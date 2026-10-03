"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useI18n } from "locales/client";

/** Usual length of each step (reading 1 to 3 photos or a plate, writing the recipes): the bar reaches about 90 % then. */
const EXPECTED_MS = { detect: 10_000, plate: 10_000, cook: 25_000 } as const;
/** The bar never shows 100 % before the answer is there. */
const CEILING = 97;

/** Percentage shown after `elapsedMs` of a step that usually takes `expectedMs`: fast first, then slower, never 100 %. */
export function estimatedPercent(elapsedMs: number, expectedMs: number): number {
  if (!(elapsedMs > 0) || !(expectedMs > 0)) return 0;
  return Math.min(CEILING, Math.round(CEILING * (1 - Math.exp((-2.4 * elapsedMs) / expectedMs))));
}

/**
 * Progress shown while the photos are read, the plate estimated or the recipes written, estimated from the usual duration
 * of each step (the answer comes in one piece, the server cannot tell how far it is), with what SahaFit is doing at that
 * moment. A panel over the page, so the user sees it wherever they scrolled.
 */
export function FridgeProgress({ mode }: { mode: keyof typeof EXPECTED_MS }) {
  const t = useI18n();
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setElapsed(Date.now() - start), 200);
    return () => clearInterval(timer);
  }, []);

  const messages =
    mode === "detect"
      ? [t("fridge.progress.detect_1"), t("fridge.progress.detect_2"), t("fridge.progress.detect_3"), t("fridge.progress.detect_4")]
      : mode === "plate"
        ? [t("fridge.progress.plate_1"), t("fridge.progress.plate_2"), t("fridge.progress.plate_3"), t("fridge.progress.plate_4")]
        : [t("fridge.progress.cook_1"), t("fridge.progress.cook_2"), t("fridge.progress.cook_3"), t("fridge.progress.cook_4"), t("fridge.progress.cook_5")];
  const expected = EXPECTED_MS[mode];
  const percent = estimatedPercent(elapsed, expected);
  // One message per slice of the usual duration; the last one stays if it takes longer
  const message = messages[Math.min(messages.length - 1, Math.floor((elapsed / expected) * messages.length))];

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm overflow-hidden rounded-3xl bg-gradient-to-br from-[#064e3b] via-[#065f46] to-[#b45309] p-6 text-white shadow-2xl ring-1 ring-white/15 rtl:bg-gradient-to-bl">
        <div className="flex items-center gap-4">
          <Image alt="" className="h-20 w-20 flex-none motion-safe:animate-float" height={80} src="/images/emojis/SahaFitChief.png" width={80} />
          <p aria-hidden className="text-5xl font-black tabular-nums" dir="ltr">
            {t("fridge.progress.percent", { n: percent })}
          </p>
        </div>
        <div
          aria-label={message}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={percent}
          className="mt-5 h-3 overflow-hidden rounded-full bg-white/20"
          role="progressbar"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-300 to-yellow-200 transition-[width] duration-200 ease-linear motion-reduce:transition-none rtl:bg-gradient-to-l"
            style={{ width: `${percent}%` }}
          />
        </div>
        {/* The message changes every few seconds: read by screen readers, not the percentage */}
        <p aria-live="polite" className="mt-4 min-h-12 text-base font-bold leading-snug">
          {message}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-white/80">{t("fridge.progress.stay")}</p>
      </div>
    </div>
  );
}
