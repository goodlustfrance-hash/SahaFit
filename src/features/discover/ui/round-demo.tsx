"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";
import { AnimatePresence, motion, useInView } from "framer-motion";

import type { Token } from "@/features/bag-rounds/model/combos";

import { techniqueName } from "@/features/bag-rounds/model/technique-texts";

/** Combinations called in turn, like a coach at ringside (the numbers of a boxing gym: 1 jab, 2 cross…). */
const COMBOS: Token[][] = [
  ["1", "2"],
  ["1", "2", "3"],
  ["1", "1", "2"],
  ["2", "3", "2"],
  ["1", "6", "3", "2"],
  ["3", "2"],
];
const ROUND_SECONDS = 180;
const CALL_EVERY_MS = 2600;

/**
 * A round of SahaFit's bag rounds, played on the page: the clock runs and the combinations appear as the voice would
 * call them. It only runs while it is on screen.
 */
export function RoundDemo() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const [seconds, setSeconds] = useState(ROUND_SECONDS - 47);
  const [call, setCall] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const clock = setInterval(() => setSeconds((value) => (value <= 1 ? ROUND_SECONDS : value - 1)), 1000);
    const calls = setInterval(() => setCall((value) => value + 1), CALL_EVERY_MS);
    return () => {
      clearInterval(clock);
      clearInterval(calls);
    };
  }, [inView]);

  const combo = COMBOS[call % COMBOS.length];
  const progress = seconds / ROUND_SECONDS;
  const circumference = 2 * Math.PI * 54;
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div
      className="relative overflow-hidden rounded-[28px] border border-amber-400/25 bg-gradient-to-br from-[#1f1a14] via-[#15120f] to-[#2a1405] p-6 shadow-[0_40px_90px_-40px_rgba(245,158,11,0.55)] sm:p-8"
      ref={ref}
    >
      <div aria-hidden className="pointer-events-none absolute -end-16 -top-16 h-56 w-56 rounded-full bg-amber-500/20 blur-3xl" />
      <div className="relative flex items-center justify-between gap-4">
        <span className="rounded-full bg-red-600 px-3 py-1 text-xs font-black uppercase tracking-widest text-white">
          {t("discover.round_label", { n: 2 })}
        </span>
        <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-200/80">
          <Volume2 aria-hidden className="h-4 w-4" />
          {t("discover.round_calls")}
        </span>
      </div>

      <div className="relative mt-6 flex items-center justify-center" dir="ltr">
        <svg aria-hidden className="h-44 w-44 -rotate-90" viewBox="0 0 120 120">
          <circle cx="60" cy="60" fill="none" r="54" stroke="rgba(251,191,36,0.15)" strokeWidth="8" />
          <circle
            cx="60"
            cy="60"
            fill="none"
            r="54"
            stroke="url(#round-gradient)"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - progress)}
            strokeLinecap="round"
            strokeWidth="8"
            style={{ transition: "stroke-dashoffset 1s linear" }}
          />
          <defs>
            <linearGradient id="round-gradient" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>
        </svg>
        <span className="absolute text-5xl font-black tabular-nums">{clock}</span>
      </div>

      <div aria-live="off" className="relative mt-6 flex min-h-[112px] flex-wrap items-center justify-center gap-2">
        <AnimatePresence mode="wait">
          <motion.div
            animate={{ opacity: 1 }}
            className="flex flex-wrap items-center justify-center gap-2"
            exit={{ opacity: 0, y: -10 }}
            initial={{ opacity: 0 }}
            key={call}
            transition={{ duration: 0.25 }}
          >
            {combo.map((token, index) => (
              <motion.span
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className="flex items-center gap-2 rounded-2xl bg-white/10 px-3 py-2 ring-1 ring-amber-400/30 backdrop-blur"
                initial={{ opacity: 0, scale: 0.6, y: 12 }}
                key={`${token}-${index}`}
                transition={{ delay: index * 0.28, type: "spring", stiffness: 420, damping: 18 }}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-sm font-black text-amber-950">
                  {token.replace(/\D/g, "") || "•"}
                </span>
                <span className="text-base font-bold">{techniqueName(token, locale)}</span>
              </motion.span>
            ))}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
