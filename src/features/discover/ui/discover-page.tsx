"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check, ChevronDown, HeartPulse } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";
import { AnimatePresence, animate, motion, MotionConfig, useInView, useReducedMotion, useScroll, useTransform } from "framer-motion";

import { RoundDemo } from "./round-demo";
import styles from "./discover.module.css";
import { AiCoachDemo } from "./ai-coach-demo";

import type { ReactNode } from "react";

import { cn } from "@/shared/lib/utils";
import { useIsNativeApp } from "@/shared/lib/native/use-native-app";
import { paths } from "@/shared/constants/paths";
import { SiteConfig } from "@/shared/config/site-config";
import { EXERCISES_FIGURE } from "@/features/discover/lib/figures";

type FeatureKey = "builder" | "ai_coach" | "pilates" | "combat" | "hiit" | "videos" | "running" | "programs" | "fridge" | "tools" | "stats";

const FEATURES: FeatureKey[] = ["builder", "ai_coach", "pilates", "combat", "hiit", "videos", "running", "programs", "fridge", "tools", "stats"];
const photo = (key: FeatureKey) => `/images/home/${key}.webp`;
// The photo rows of the hero on phones, each shown twice in a row so the loop has no seam
const ROWS: FeatureKey[][] = [FEATURES.slice(0, 6), FEATURES.slice(5)];
// The photo wall of the hero on larger screens: three columns, shown twice too
const WALL: FeatureKey[][] = [
  ["combat", "running", "fridge"],
  ["builder", "pilates", "programs"],
  ["videos", "hiit", "stats"],
];

const eyebrow = "text-sm font-bold uppercase tracking-[0.18em] text-amber-400";
const title = "text-balance break-words text-4xl font-black uppercase leading-[0.95] tracking-tight sm:text-6xl";
const goldButton = cn(
  styles.shine,
  "inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 px-7 text-lg font-black uppercase tracking-wide text-amber-950 !no-underline shadow-[0_18px_40px_-14px_rgba(245,158,11,0.8)] transition-transform hover:scale-[1.03] active:scale-[0.98] rtl:bg-gradient-to-l",
);
const faqLink = "font-bold text-amber-300 underline underline-offset-4 hover:text-amber-200";
const lineButton =
  "inline-flex min-h-14 items-center justify-center rounded-full border-2 border-white/25 px-7 text-lg font-black uppercase tracking-wide text-[#f7f1e8] !no-underline backdrop-blur transition hover:border-amber-400 hover:text-amber-300";

/** Rises into place the first time it is on screen. */
function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
      viewport={{ once: true, amount: 0.2 }}
      whileInView={{ opacity: 1, y: 0 }}
    >
      {children}
    </motion.div>
  );
}

/** A figure that counts up once on screen (written in full for search engines and without JavaScript). */
function CountUp({ to, suffix = "" }: { to: number; suffix?: string }) {
  const locale = useCurrentLocale();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.8 });
  const [value, setValue] = useState(to);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setValue(0);
    setArmed(true);
  }, []);

  useEffect(() => {
    if (!armed || !inView) return;
    const controls = animate(0, to, { duration: 1.6, ease: "easeOut", onUpdate: (latest) => setValue(Math.round(latest)) });
    return () => controls.stop();
  }, [armed, inView, to]);

  return (
    <span className="tabular-nums" ref={ref}>
      {value.toLocaleString(locale)}
      {suffix}
    </span>
  );
}

/** A phone showing one of the app's screens. */
function Phone({ src, alt, height, className, priority }: { src: string; alt: string; height: number; className?: string; priority?: boolean }) {
  return (
    <div className={cn("overflow-hidden rounded-[40px] border-[9px] border-black bg-black shadow-[0_50px_100px_-40px_rgba(0,0,0,0.95)] ring-1 ring-amber-400/30", className)}>
      <Image alt={alt} className="h-auto w-full" height={height} priority={priority} sizes="300px" src={src} width={390} />
    </div>
  );
}

/** One step of the scroll story: it becomes the phone's screen when it is in the middle of the screen. */
function StoryStep({ index, onActive, children }: { index: number; onActive: (index: number) => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-45% 0px -45% 0px" });
  useEffect(() => {
    if (inView) onActive(index);
  }, [inView, index, onActive]);
  return (
    <div className="flex min-h-0 flex-col justify-center py-10 md:min-h-[80vh] md:py-0" ref={ref}>
      {children}
    </div>
  );
}

/** A heartbeat line drawn again and again, with the pulse beating beside it. */
function PulseLine() {
  return (
    <div className="mt-6 flex min-w-0 items-center gap-4 rounded-2xl border border-red-500/30 bg-red-500/10 p-4" dir="ltr">
      <HeartPulse aria-hidden className={cn(styles.beat, "h-9 w-9 flex-none text-red-400")} />
      <svg aria-hidden className="h-12 w-full min-w-0 flex-1" preserveAspectRatio="none" viewBox="0 0 400 60">
        <path
          className={styles.ecg}
          d="M0 34 H70 L80 26 L90 40 L100 6 L112 56 L122 34 H200 L210 26 L220 40 L230 6 L242 56 L252 34 H330 L340 26 L350 40 L360 6 L372 56 L382 34 H400"
          fill="none"
          stroke="#f87171"
          strokeLinejoin="round"
          strokeWidth="3"
        />
      </svg>
      <span className="text-3xl font-black tabular-nums text-red-300">72</span>
    </div>
  );
}

/**
 * saha-fit.com/decouvrir: SahaFit presented to future clients. Photos that keep moving, a round played live, the app's
 * screens told as you scroll, the coaches' part, questions, and the ways to sign up or try without an account. In the
 * brand's night and gold whatever the theme; the motion calms down for people who ask their device for less.
 *
 * `platformLinks`: whether the answer to "Is there an app?" may point to the Android download and the iPhone page. The
 * route decides it on the server from the user agent (a browser only): the store apps, the iPhone app above all
 * (Apple guidelines 2.3.10 and 3.1.1), get a neutral answer that names no other platform nor store. Off by default, so
 * that a render without it is safe for the iPhone app; the client check is only a second guard.
 */
export function DiscoverPage({ platformLinks = false }: { platformLinks?: boolean }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const inApp = useIsNativeApp();
  const appAnswer =
    platformLinks && !inApp
      ? t("discover.faq_a1", {
          android: (
            <Link className={faqLink} dir="ltr" href={`/${locale}${paths.androidApp}`}>
              {`${SiteConfig.domain}${paths.androidApp}`}
            </Link>
          ),
          iphone: (
            <Link className={faqLink} dir="ltr" href={`/${locale}${paths.iphone}`}>
              {`${SiteConfig.domain}${paths.iphone}`}
            </Link>
          ),
        })
      : t("discover.faq_a1_app");
  const signUp = `/${locale}/auth/signup`;
  const [story, setStory] = useState(0);
  const [openQuestion, setOpenQuestion] = useState<number | null>(0);
  const coachRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: coachRef, offset: ["start end", "end start"] });
  const reduceMotion = useReducedMotion();
  const coachY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [60, -60]);

  const heroWords = `${t("discover.hero_title_1")} ${t("discover.hero_title_2")}`.split(" ");
  const firstLineWords = t("discover.hero_title_1").split(" ").length;
  const marqueeWords = [
    t("discover.sport_fitness"),
    t("discover.sport_pilates"),
    t("discover.sport_boxing"),
    t("discover.sport_muay_thai"),
    t("discover.sport_mma"),
    t("discover.sport_grappling"),
    t("discover.hiit_title"),
    t("discover.running_title"),
    t("discover.programs_title"),
  ];
  const storySteps = [
    { title: t("discover.builder_title"), text: t("discover.builder_text"), src: "/images/discover/app-home.webp", height: 707, alt: t("discover.phone_alt") },
    { title: t("discover.pulse_title"), text: t("discover.pulse_text"), src: "/images/discover/app-pulse.webp", height: 946, alt: t("discover.pulse_alt") },
    { title: t("discover.orm_title"), text: t("discover.orm_caption"), src: "/images/discover/app-one-rep-max.webp", height: 661, alt: t("discover.orm_alt") },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="overflow-x-clip bg-[#0b0a09] text-[#f7f1e8] [color-scheme:dark]">
        {/* Hero */}
        <section className="relative isolate px-4 pb-12 pt-10 md:pb-20 md:pt-14">
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
            <div className={cn(styles.glow, "absolute -top-40 end-[-10%] h-[520px] w-[520px] rounded-full bg-amber-500/25 blur-[120px]")} />
            <div className={cn(styles.glow, "absolute -bottom-40 start-[-20%] h-[420px] w-[420px] rounded-full bg-orange-700/25 blur-[120px]")} />
          </div>

          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10">
            <div>
              <motion.p animate={{ opacity: 1, y: 0 }} className={eyebrow} initial={{ opacity: 0, y: 12 }} transition={{ duration: 0.6 }}>
                {t("discover.hero_eyebrow")}
              </motion.p>
              <h1 className="mt-4 text-balance break-words text-[clamp(2.9rem,12vw,5.5rem)] font-black uppercase leading-[0.9] tracking-tight">
                {heroWords.map((word, index) => (
                  <motion.span
                    animate={{ opacity: 1, y: 0, rotate: 0 }}
                    className={cn("inline-block pe-[0.25em]", index >= firstLineWords && "text-transparent bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 bg-clip-text")}
                    initial={{ opacity: 0, y: 40, rotate: 4 }}
                    key={`${word}-${index}`}
                    transition={{ duration: 0.7, delay: 0.15 + index * 0.09, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {word}
                  </motion.span>
                ))}
              </h1>
              <motion.p
                animate={{ opacity: 1, y: 0 }}
                className="mt-6 max-w-xl text-lg leading-relaxed text-[#cfc5b8] sm:text-xl"
                initial={{ opacity: 0, y: 16 }}
                transition={{ duration: 0.7, delay: 0.6 }}
              >
                {t("discover.hero_lead")}
              </motion.p>
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                className="mt-8 flex flex-wrap gap-3"
                initial={{ opacity: 0, y: 16 }}
                transition={{ duration: 0.7, delay: 0.75 }}
              >
                <Link className={goldButton} href={signUp}>
                  {t("discover.cta_signup")}
                  <ArrowRight aria-hidden className="h-5 w-5 rtl:rotate-180" />
                </Link>
                <Link className={lineButton} href={`/${locale}/seance`}>
                  {t("discover.cta_try")}
                </Link>
              </motion.div>
              <motion.p animate={{ opacity: 1 }} className="mt-5 text-sm font-semibold text-[#a99d8f]" initial={{ opacity: 0 }} transition={{ delay: 1 }}>
                {t("discover.trust_line")}
              </motion.p>
            </div>

            {/* Photo wall (tablets and computers) */}
            <div className={cn(styles.fadeEdgesY, "relative hidden h-[560px] overflow-hidden sm:block")}>
              <div className="grid h-full grid-cols-3 gap-3" dir="ltr">
                {WALL.map((column, columnIndex) => (
                  <div className="overflow-hidden" key={columnIndex}>
                    <div className={cn("flex flex-col gap-3", [styles.columnUp, styles.columnDown, styles.columnSlow][columnIndex])}>
                      {[...column, ...column].map((key, index) => (
                        <div className="relative aspect-[4/5] overflow-hidden rounded-3xl" key={`${key}-${index}`}>
                          <Image alt="" className="object-cover" fill priority={index < 2} sizes="200px" src={photo(key)} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className={cn(styles.float, "absolute bottom-8 start-1/2 w-[200px] -translate-x-1/2 rtl:translate-x-1/2")}>
                <Phone alt={t("discover.phone_alt")} height={707} priority src="/images/discover/app-home.webp" />
              </div>
            </div>
          </div>

          {/* Photo rows (phones) */}
          <div className={cn(styles.fadeEdgesX, "-mx-4 mt-10 grid gap-3 overflow-hidden sm:hidden")} dir="ltr">
            {[styles.rowLeft, styles.rowRight].map((animation, rowIndex) => (
              <div className={cn("flex w-max gap-3", animation)} key={rowIndex}>
                {[...ROWS[rowIndex], ...ROWS[rowIndex]].map((key, index) => (
                  <div className="relative h-44 w-36 flex-none overflow-hidden rounded-2xl" key={`${key}-${index}`}>
                    <Image alt="" className="object-cover" fill priority={rowIndex === 0 && index < 3} sizes="144px" src={photo(key)} />
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-col items-center gap-1 text-xs font-bold uppercase tracking-[0.3em] text-[#a99d8f]">
            {t("discover.scroll_hint")}
            <ChevronDown aria-hidden className={cn(styles.bob, "h-5 w-5 text-amber-400")} />
          </div>
        </section>

        {/* Marquee band */}
        <div aria-hidden className="overflow-hidden py-6">
          <div className="-mx-6 -rotate-2 bg-gradient-to-r from-amber-400 to-orange-500 py-3 text-amber-950 shadow-[0_20px_50px_-20px_rgba(245,158,11,0.7)]">
            <div className={cn(styles.marquee, "flex w-max gap-8 whitespace-nowrap")}>
              {[...marqueeWords, ...marqueeWords].map((word, index) => (
                <span className="flex items-center gap-8 text-2xl font-black uppercase tracking-tight sm:text-3xl" key={index}>
                  {word}
                  <span className="text-amber-900/60">✦</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        <main className="mx-auto max-w-6xl px-4">
          {/* Figures */}
          <section className="grid grid-cols-2 gap-3 pt-14 md:grid-cols-4">
            {(
              [
                { value: EXERCISES_FIGURE, suffix: "+", label: "stat_exercises" },
                { value: 7, suffix: "", label: "stat_languages" },
                { value: 4, suffix: "", label: "stat_combat" },
                { value: 3, suffix: "", label: "stat_steps" },
              ] as const
            ).map((figure, index) => (
              <Reveal className="rounded-3xl border border-white/10 bg-white/[0.03] p-5" delay={index * 0.08} key={figure.label}>
                <p className="text-4xl font-black text-amber-400 sm:text-5xl" dir="ltr">
                  <CountUp suffix={figure.suffix} to={figure.value} />
                </p>
                <p className="mt-1 text-sm font-semibold text-[#cfc5b8]">{t(`discover.${figure.label}`)}</p>
              </Reveal>
            ))}
          </section>

          {/* A round, live */}
          <section className="grid grid-cols-1 items-center gap-10 pt-24 md:grid-cols-2">
            <Reveal>
              <p className={eyebrow}>{t("discover.highlights_eyebrow")}</p>
              <h2 className={cn("mt-3", title)}>{t("discover.ring_title")}</h2>
              <p className="mt-5 max-w-lg text-lg leading-relaxed text-[#cfc5b8]">{t("discover.ring_text")}</p>
              <p className="mt-3 max-w-lg text-[#a99d8f]">{t("discover.combat_text")}</p>
            </Reveal>
            <Reveal delay={0.15}>
              <RoundDemo />
            </Reveal>
          </section>

          {/* The AI coach, live */}
          <section className="grid grid-cols-1 items-center gap-10 pt-24 md:grid-cols-2">
            <Reveal className="md:order-2">
              <p className={eyebrow}>{t("discover.ai_eyebrow")}</p>
              <h2 className={cn("mt-3", title)}>{t("discover.ai_title")}</h2>
              <p className="mt-5 max-w-lg text-lg leading-relaxed text-[#cfc5b8]">{t("discover.ai_text")}</p>
              <ul className="mt-5 grid gap-2 text-[#efe7dc]">
                {(["ai_point_profile", "ai_point_modules", "ai_point_coach"] as const).map((key) => (
                  <li className="flex gap-2" key={key}>
                    <Check aria-hidden className="mt-1 h-5 w-5 flex-none text-amber-400" />
                    {t(`discover.${key}`)}
                  </li>
                ))}
              </ul>
              <Link className={cn("mt-7", goldButton)} href={`/${locale}/ai-coach`}>
                {t("discover.ai_cta")}
                <ArrowRight aria-hidden className="h-5 w-5 rtl:rotate-180" />
              </Link>
            </Reveal>
            <Reveal className="md:order-1" delay={0.15}>
              <AiCoachDemo />
            </Reveal>
          </section>

          {/* Three steps */}
          <section className="pt-24">
            <Reveal>
              <p className={eyebrow}>{t("discover.steps_eyebrow")}</p>
              <h2 className={cn("mt-3", title)}>{t("discover.steps_title")}</h2>
            </Reveal>
            <div className="relative mt-10">
              <div aria-hidden className="absolute start-0 end-0 top-12 hidden h-px bg-gradient-to-r from-amber-400/0 via-amber-400/60 to-amber-400/0 sm:block" />
              <ol className="relative grid grid-cols-1 gap-4 sm:grid-cols-3">
                {([1, 2, 3] as const).map((step, index) => (
                  <motion.li
                    className="grid h-full content-start gap-3 rounded-3xl border border-white/10 bg-[#15120f] p-6"
                    initial={{ opacity: 0, y: 28 }}
                    key={step}
                    transition={{ duration: 0.7, delay: index * 0.12, ease: [0.22, 1, 0.36, 1] }}
                    viewport={{ once: true, amount: 0.2 }}
                    whileInView={{ opacity: 1, y: 0 }}
                  >
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-2xl font-black text-amber-950">
                      {step}
                    </span>
                    <h3 className="text-2xl font-black">{t(`discover.step${step}_title`)}</h3>
                    <p className="text-[#cfc5b8]">{t(`discover.step${step}_text`)}</p>
                  </motion.li>
                ))}
              </ol>
            </div>
          </section>

          {/* Everything SahaFit does: a swipe on phones, a grid on computers */}
          <section className="pt-24">
            <Reveal>
              <p className={eyebrow}>{t("discover.features_eyebrow")}</p>
              <h2 className={cn("mt-3", title)}>{t("discover.features_title")}</h2>
            </Reveal>
            <div
              className={cn(
                styles.noScrollbar,
                "-mx-4 mt-10 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0",
              )}
            >
              {FEATURES.map((key, index) => (
                <motion.article
                  className="group relative h-[440px] w-[78vw] max-w-[340px] flex-none snap-start overflow-hidden rounded-[28px] bg-[#15120f] sm:h-[400px] sm:w-auto sm:max-w-none"
                  initial={{ opacity: 0, y: 30 }}
                  key={key}
                  transition={{ duration: 0.6, delay: (index % 2) * 0.1 }}
                  viewport={{ once: true, amount: 0.2 }}
                  whileInView={{ opacity: 1, y: 0 }}
                >
                  <Image
                    alt=""
                    className="object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-110"
                    fill
                    sizes="(min-width: 640px) 380px, 78vw"
                    src={photo(key)}
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/0 via-black/20 to-black/90" />
                  <div className="absolute inset-x-0 bottom-0 grid gap-2 p-6">
                    <h3 className="text-3xl font-black uppercase leading-none">{t(`discover.${key}_title`)}</h3>
                    <p className="text-[15px] leading-snug text-[#efe7dc]">{t(`discover.${key}_text`)}</p>
                  </div>
                </motion.article>
              ))}
            </div>
          </section>

          {/* The app, told as you scroll */}
          <section className="pt-24">
            <Reveal>
              <p className={eyebrow}>{t("discover.screens_eyebrow")}</p>
              <h2 className={cn("mt-3", title)}>{t("discover.screens_title")}</h2>
            </Reveal>
            <div className="mt-6 grid grid-cols-1 gap-10 md:grid-cols-2">
              <div className="hidden md:block">
                <div className="sticky top-28 flex h-[70vh] items-center justify-center">
                  <div className="relative w-[240px]">
                    <AnimatePresence mode="wait">
                      <motion.div
                        animate={{ opacity: 1, scale: 1, rotate: -2 }}
                        exit={{ opacity: 0, scale: 0.94, rotate: 2 }}
                        initial={{ opacity: 0, scale: 0.94, rotate: 2 }}
                        key={story}
                        transition={{ duration: 0.45 }}
                      >
                        <Phone alt={storySteps[story].alt} height={storySteps[story].height} src={storySteps[story].src} />
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>
              </div>
              <div>
                {storySteps.map((step, index) => (
                  <StoryStep index={index} key={step.src} onActive={setStory}>
                    <Reveal>
                      <span className="text-sm font-black text-amber-400" dir="ltr">
                        0{index + 1} / 0{storySteps.length}
                      </span>
                      <h3 className="mt-2 text-balance break-words text-3xl font-black uppercase leading-none sm:text-5xl">{step.title}</h3>
                      <p className="mt-4 max-w-md text-lg leading-relaxed text-[#cfc5b8]">{step.text}</p>
                      {index === 1 && <PulseLine />}
                      <div className="mx-auto mt-8 w-[240px] md:hidden">
                        <Phone alt={step.alt} height={step.height} src={step.src} />
                      </div>
                    </Reveal>
                  </StoryStep>
                ))}
              </div>
            </div>
          </section>

          {/* Coaches */}
          <section className="pt-24" ref={coachRef}>
            <div className="relative grid grid-cols-1 items-center gap-10 overflow-hidden rounded-[36px] border border-amber-400/25 bg-gradient-to-br from-[#2a1d10] via-[#17120d] to-[#0f0c0a] p-6 sm:p-12 md:grid-cols-[1.1fr_0.9fr] rtl:bg-gradient-to-bl">
              <div aria-hidden className={cn(styles.glow, "pointer-events-none absolute -start-24 -top-24 h-72 w-72 rounded-full bg-amber-500/20 blur-3xl")} />
              <Reveal className="relative">
                <p className={eyebrow}>{t("discover.coach_eyebrow")}</p>
                <h2 className={cn("mt-3", title)}>{t("discover.coach_title")}</h2>
                <ul className="mt-7 grid gap-4">
                  {([1, 2, 3, 4] as const).map((point, index) => (
                    <motion.li
                      className="flex gap-3 text-lg"
                      initial={{ opacity: 0, x: -16 }}
                      key={point}
                      transition={{ delay: 0.1 + index * 0.1, duration: 0.5 }}
                      viewport={{ once: true, amount: 0.6 }}
                      whileInView={{ opacity: 1, x: 0 }}
                    >
                      <span className="mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-full bg-amber-400 text-amber-950">
                        <Check aria-hidden className="h-4 w-4" strokeWidth={3} />
                      </span>
                      <span>{t(`discover.coach_point${point}`)}</span>
                    </motion.li>
                  ))}
                </ul>
                <Link className={cn("mt-9", goldButton)} href={signUp}>
                  {t("discover.coach_cta")}
                  <ArrowRight aria-hidden className="h-5 w-5 rtl:rotate-180" />
                </Link>
              </Reveal>
              <motion.div className="relative mx-auto w-full max-w-sm overflow-hidden rounded-[28px]" style={{ y: coachY }}>
                <Image alt={t("discover.coach_image_alt")} className="h-auto w-full" height={800} sizes="(min-width: 768px) 30vw, 90vw" src={photo("programs")} width={640} />
              </motion.div>
            </div>
          </section>

          {/* Questions */}
          <section className="pt-24">
            <Reveal>
              <p className={eyebrow}>{t("discover.faq_eyebrow")}</p>
              <h2 className={cn("mt-3", title)}>{t("discover.faq_title")}</h2>
            </Reveal>
            <div className="mt-10 grid gap-3">
              {([1, 2, 3, 4, 5] as const).map((question) => {
                const open = openQuestion === question;
                return (
                  <Reveal key={question}>
                    <div className={cn("rounded-3xl border bg-[#15120f] transition-colors", open ? "border-amber-400/50" : "border-white/10")}>
                      <button
                        aria-expanded={open}
                        className="flex w-full items-center justify-between gap-4 px-6 py-5 text-start text-lg font-bold"
                        onClick={() => setOpenQuestion(open ? null : question)}
                        type="button"
                      >
                        {t(`discover.faq_q${question}`)}
                        <ChevronDown aria-hidden className={cn("h-5 w-5 flex-none text-amber-400 transition-transform duration-300", open && "rotate-180")} />
                      </button>
                      <AnimatePresence initial={false}>
                        {open && (
                          <motion.div
                            animate={{ height: "auto", opacity: 1 }}
                            className="overflow-hidden"
                            exit={{ height: 0, opacity: 0 }}
                            initial={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.3 }}
                          >
                            <p className="px-6 pb-5 text-[#cfc5b8]">{question === 1 ? appAnswer : t(`discover.faq_a${question}`)}</p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </section>

          {/* Last call */}
          <Reveal className="pb-14 pt-24">
            <section className="relative grid justify-items-center gap-5 overflow-hidden rounded-[40px] border border-white/10 px-6 py-16 text-center">
              <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
                <Image alt="" className="object-cover opacity-30" fill sizes="100vw" src={photo("combat")} />
                <div className="absolute inset-0 bg-gradient-to-b from-[#0b0a09]/70 via-[#0b0a09]/85 to-[#0b0a09]" />
                <div className={cn(styles.glow, "absolute start-1/2 top-0 h-80 w-80 -translate-x-1/2 rounded-full bg-amber-500/30 blur-[100px] rtl:translate-x-1/2")} />
              </div>
              <p className={eyebrow}>{t("discover.final_eyebrow")}</p>
              <h2 className={cn(title, "max-w-3xl")}>{t("discover.final_title")}</h2>
              <p className="max-w-xl text-lg text-[#cfc5b8]">{t("discover.final_lead")}</p>
              <div className="mt-3 flex flex-wrap justify-center gap-3">
                <Link className={goldButton} href={signUp}>
                  {t("discover.cta_signup")}
                  <ArrowRight aria-hidden className="h-5 w-5 rtl:rotate-180" />
                </Link>
                {/* Not the home page: for a visitor it is this very page */}
                <Link className={lineButton} href={`/${locale}/seance`}>
                  {t("discover.cta_try")}
                </Link>
              </div>
              <p className="mt-4 text-sm text-[#a99d8f]">{t("discover.contact", { email: SiteConfig.email.contact })}</p>
            </section>
          </Reveal>
        </main>
      </div>
    </MotionConfig>
  );
}
