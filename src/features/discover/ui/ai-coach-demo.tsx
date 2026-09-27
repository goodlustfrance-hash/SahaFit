"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronRight, Sparkles } from "lucide-react";
import { useI18n } from "locales/client";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";

const SCENES = [1, 2, 3] as const;
/** Pause on a finished exchange before the next one */
const HOLD_MS = 3200;
const WORD_MS = 70;

/**
 * The AI coach, played on the page: a question, the answer written as it streams in the app, then the button to the
 * module it opens. Three exchanges in a loop, only while the card is on screen; all at once with reduced motion.
 */
export function AiCoachDemo() {
  const t = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const reduced = useReducedMotion();
  const [scene, setScene] = useState(0);
  const [words, setWords] = useState(0);

  const number = SCENES[scene];
  const question = t(`discover.ai_demo_q${number}`);
  const answer = t(`discover.ai_demo_a${number}`).split(" ");
  const done = reduced || words >= answer.length;

  useEffect(() => {
    if (!inView || reduced) return;
    const timer = done
      ? setTimeout(() => {
          setScene((value) => (value + 1) % SCENES.length);
          setWords(0);
        }, HOLD_MS)
      : setTimeout(() => setWords((value) => value + 1), words === 0 ? 900 : WORD_MS);
    return () => clearTimeout(timer);
  }, [inView, reduced, done, words]);

  return (
    <div
      className="relative overflow-hidden rounded-[28px] border border-amber-400/25 bg-gradient-to-br from-[#1f1a14] via-[#15120f] to-[#2a1405] p-5 shadow-[0_40px_90px_-40px_rgba(245,158,11,0.55)] sm:p-6"
      ref={ref}
    >
      <div aria-hidden className="pointer-events-none absolute -start-16 -top-16 h-56 w-56 rounded-full bg-amber-500/20 blur-3xl" />
      <div className="relative flex items-center gap-2 border-b border-white/10 pb-3">
        <Image alt="" className="h-8 w-8 rounded-full ring-1 ring-amber-400/50" height={32} src="/sahafit-icon.png" width={32} />
        <span className="font-black">{t("discover.ai_demo_label")}</span>
        <Sparkles aria-hidden className="ms-auto h-4 w-4 text-amber-300" />
      </div>

      <div aria-live="off" className="relative mt-4 flex min-h-[260px] flex-col gap-3">
        <AnimatePresence mode="wait">
          <motion.div
            animate={{ opacity: 1 }}
            className="flex flex-col gap-3"
            exit={{ opacity: 0, y: -12 }}
            initial={{ opacity: 0 }}
            key={scene}
            transition={{ duration: 0.3 }}
          >
            <motion.p
              animate={{ opacity: 1, y: 0 }}
              className="max-w-[85%] self-end rounded-3xl rounded-ee-md bg-gradient-to-br from-amber-300 to-orange-500 px-4 py-2.5 text-[15px] font-semibold text-amber-950"
              initial={{ opacity: 0, y: 10 }}
            >
              {question}
            </motion.p>
            <div className="max-w-[90%] self-start rounded-3xl rounded-es-md bg-white/10 px-4 py-3 text-[15px] leading-relaxed text-[#f7f1e8] ring-1 ring-white/10">
              {words === 0 && !reduced ? (
                <span aria-hidden className="flex gap-1 py-1.5">
                  {[0, 1, 2].map((dot) => (
                    <motion.span
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      className="h-2 w-2 rounded-full bg-amber-300"
                      key={dot}
                      transition={{ duration: 1, repeat: Infinity, delay: dot * 0.15 }}
                    />
                  ))}
                </span>
              ) : (
                (reduced ? answer : answer.slice(0, words)).join(" ")
              )}
            </div>
            {done && (
              <motion.span
                animate={{ opacity: 1, scale: 1 }}
                className="flex max-w-[90%] items-center gap-3 self-start rounded-2xl border border-amber-400/40 bg-amber-400/10 px-3 py-2.5 text-sm font-bold text-amber-200"
                initial={{ opacity: 0, scale: 0.9 }}
                transition={{ type: "spring", stiffness: 380, damping: 22 }}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 text-amber-950">
                  <Sparkles aria-hidden className="h-4 w-4" />
                </span>
                {t(`discover.ai_demo_b${number}`)}
                <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
              </motion.span>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
