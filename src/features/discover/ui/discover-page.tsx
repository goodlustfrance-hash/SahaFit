import Link from "next/link";
import Image from "next/image";
import { Check, ChevronDown } from "lucide-react";
import { getI18n } from "locales/server";

import { SiteConfig } from "@/shared/config/site-config";

type Feature = { key: "builder" | "combat" | "hiit" | "videos" | "running" | "programs" | "fridge" | "tools" | "stats"; image: string };

const FEATURES: Feature[] = [
  { key: "builder", image: "/images/home/builder.webp" },
  { key: "combat", image: "/images/home/combat.webp" },
  { key: "hiit", image: "/images/home/hiit.webp" },
  { key: "videos", image: "/images/home/videos.webp" },
  { key: "running", image: "/images/home/running.webp" },
  { key: "programs", image: "/images/home/programs.webp" },
  { key: "fridge", image: "/images/home/fridge.webp" },
  { key: "tools", image: "/images/home/tools.webp" },
  { key: "stats", image: "/images/home/stats.webp" },
];

const eyebrow = "text-sm font-bold uppercase tracking-[0.16em] text-amber-400";
const sectionTitle = "text-balance text-4xl font-black uppercase leading-none sm:text-5xl";
const goldButton =
  "inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-r from-amber-400 to-amber-500 px-6 text-lg font-black uppercase tracking-wide text-amber-950 !no-underline shadow-lg shadow-amber-500/30 transition hover:brightness-105 rtl:bg-gradient-to-l";
const lineButton =
  "inline-flex min-h-12 items-center justify-center rounded-full border-2 border-amber-400/60 px-6 text-lg font-black uppercase tracking-wide text-[#f7f1e8] !no-underline transition hover:border-amber-400";

/**
 * Presentation of SahaFit for future clients (the link the owner sends: saha-fit.com/decouvrir). Public, in the
 * brand's night and gold whatever the theme, with the way to sign up or try a workout without an account.
 */
export async function DiscoverPage({ locale }: { locale: string }) {
  const t = await getI18n();
  const signUp = `/${locale}/auth/signup`;

  return (
    <div className="bg-[#0f0e0d] px-4 pb-12 text-[#f7f1e8] [color-scheme:dark]">
      {/* Hero */}
      <header className="-mx-4 bg-[radial-gradient(70%_90%_at_85%_10%,rgba(245,158,11,0.25),transparent_60%),linear-gradient(170deg,#0f0e0d_0%,#181512_55%,#451a03_150%)] px-4 pb-16 pt-10">
        <div className="mx-auto grid max-w-5xl items-center gap-10 md:grid-cols-[1.2fr_0.8fr]">
          <div>
            <p className={eyebrow}>{t("discover.hero_eyebrow")}</p>
            <h1 className="mt-3 text-balance text-5xl font-black uppercase leading-[0.95] sm:text-7xl">
              {t("discover.hero_title_1")} <span className="block text-amber-400">{t("discover.hero_title_2")}</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#c7bcae]">{t("discover.hero_lead")}</p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {(["sport_fitness", "sport_boxing", "sport_muay_thai", "sport_mma", "sport_grappling"] as const).map((key) => (
                <li className="rounded-full bg-amber-400/10 px-3 py-1 text-sm font-bold uppercase tracking-wide text-amber-400" key={key}>
                  {t(`discover.${key}`)}
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link className={goldButton} href={signUp}>
                {t("discover.cta_signup")}
              </Link>
              <Link className={lineButton} href={`/${locale}/workout`}>
                {t("discover.cta_try")}
              </Link>
            </div>
          </div>
          <Image
            alt={t("discover.phone_alt")}
            className="mx-auto w-full max-w-[280px] rounded-[34px] border-8 border-black shadow-[0_40px_80px_-30px_rgba(0,0,0,0.9)] ring-1 ring-amber-400/25"
            height={707}
            priority
            src="/images/discover/app-home.webp"
            width={390}
          />
        </div>
      </header>

      <main className="mx-auto max-w-5xl">
        {/* How it works: a real sequence */}
        <section className="pt-16">
          <p className={eyebrow}>{t("discover.steps_eyebrow")}</p>
          <h2 className={`mt-2 ${sectionTitle}`}>{t("discover.steps_title")}</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {([1, 2, 3] as const).map((step) => (
              <li className="grid content-start gap-2 rounded-2xl border border-[#342d26] bg-[#1f1b17] p-5" key={step}>
                <span className="text-5xl font-black leading-none text-amber-400">{step}</span>
                <h3 className="text-xl font-bold">{t(`discover.step${step}_title`)}</h3>
                <p className="text-[#c7bcae]">{t(`discover.step${step}_text`)}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Features, with the app's pictures */}
        <section className="pt-16">
          <p className={eyebrow}>{t("discover.features_eyebrow")}</p>
          <h2 className={`mt-2 ${sectionTitle}`}>{t("discover.features_title")}</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ key, image }) => (
              <article className="relative flex min-h-72 items-end overflow-hidden rounded-2xl bg-[#1f1b17]" key={key}>
                <Image alt="" className="object-cover" fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" src={image} />
                <div className="absolute inset-0 bg-gradient-to-b from-transparent from-30% to-black/85" />
                <div className="relative grid gap-1.5 p-5">
                  <h3 className="text-2xl font-black uppercase">{t(`discover.${key}_title`)}</h3>
                  <p className="text-[15px] leading-snug text-[#efe7dc]">{t(`discover.${key}_text`)}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* What makes it different */}
        <section className="pt-16">
          <p className={eyebrow}>{t("discover.highlights_eyebrow")}</p>
          <h2 className={`mt-2 ${sectionTitle}`}>{t("discover.highlights_title")}</h2>
          <div className="mt-8 grid border-t border-[#342d26] md:grid-cols-2 md:gap-x-10">
            {(["ring", "pulse", "exercises", "languages"] as const).map((key) => (
              <div className="grid gap-1.5 border-b border-[#342d26] py-5" key={key}>
                <h3 className="text-xl font-bold">{t(`discover.${key}_title`)}</h3>
                <p className="text-[#c7bcae]">{t(`discover.${key}_text`)}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Screens */}
        <section className="pt-16">
          <p className={eyebrow}>{t("discover.screens_eyebrow")}</p>
          <h2 className={`mt-2 ${sectionTitle}`}>{t("discover.screens_title")}</h2>
          <div className="mt-8 grid items-start gap-8 sm:grid-cols-2">
            {(
              [
                { src: "/images/discover/app-pulse.webp", height: 946, alt: "pulse_alt", caption: "pulse_caption" },
                { src: "/images/discover/app-one-rep-max.webp", height: 661, alt: "orm_alt", caption: "orm_caption" },
              ] as const
            ).map((screen) => (
              <figure className="grid justify-items-center gap-3" key={screen.src}>
                <Image
                  alt={t(`discover.${screen.alt}`)}
                  className="w-full max-w-[250px] rounded-[28px] border-[7px] border-black"
                  height={screen.height}
                  src={screen.src}
                  width={390}
                />
                <figcaption className="max-w-[30ch] text-center text-[15px] text-[#c7bcae]">{t(`discover.${screen.caption}`)}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* Coaches */}
        <section className="pt-16">
          <div className="grid items-center gap-8 rounded-3xl border border-amber-400/30 bg-gradient-to-br from-[#2a1f14] to-[#1a1511] p-6 sm:p-10 md:grid-cols-[1.1fr_0.9fr] rtl:bg-gradient-to-bl">
            <div>
              <p className={eyebrow}>{t("discover.coach_eyebrow")}</p>
              <h2 className={`mt-2 ${sectionTitle}`}>{t("discover.coach_title")}</h2>
              <ul className="mt-6 grid gap-3">
                {([1, 2, 3, 4] as const).map((point) => (
                  <li className="flex gap-3" key={point}>
                    <Check aria-hidden className="mt-1 h-5 w-5 flex-none text-amber-400" />
                    <span>{t(`discover.coach_point${point}`)}</span>
                  </li>
                ))}
              </ul>
              <Link className={`mt-7 ${goldButton}`} href={signUp}>
                {t("discover.coach_cta")}
              </Link>
            </div>
            <Image
              alt={t("discover.coach_image_alt")}
              className="h-auto w-full rounded-2xl"
              height={650}
              sizes="(min-width: 768px) 40vw, 100vw"
              src="/images/home/programs.webp"
              width={520}
            />
          </div>
        </section>

        {/* Questions */}
        <section className="pt-16">
          <p className={eyebrow}>{t("discover.faq_eyebrow")}</p>
          <h2 className={`mt-2 ${sectionTitle}`}>{t("discover.faq_title")}</h2>
          <div className="mt-8 grid gap-3">
            {([1, 2, 3, 4, 5] as const).map((question) => (
              <details className="group rounded-2xl border border-[#342d26] bg-[#1f1b17] px-5" key={question}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 text-lg font-bold [&::-webkit-details-marker]:hidden">
                  {t(`discover.faq_q${question}`)}
                  <ChevronDown aria-hidden className="h-5 w-5 flex-none text-amber-400 transition-transform group-open:rotate-180" />
                </summary>
                <p className="pb-4 text-[#c7bcae]">{t(`discover.faq_a${question}`)}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final call */}
        <section className="mt-16 grid justify-items-center gap-4 rounded-3xl border border-[#342d26] bg-[radial-gradient(80%_120%_at_50%_0%,rgba(245,158,11,0.28),transparent_70%)] px-5 py-12 text-center">
          <p className={eyebrow}>{t("discover.final_eyebrow")}</p>
          <h2 className={sectionTitle}>{t("discover.final_title")}</h2>
          <p className="max-w-xl text-lg text-[#c7bcae]">{t("discover.final_lead")}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Link className={goldButton} href={signUp}>
              {t("discover.cta_signup")}
            </Link>
            <Link className={lineButton} href={`/${locale}`}>
              {t("discover.final_cta_home")}
            </Link>
          </div>
          <p className="mt-4 text-sm text-[#c7bcae]">{t("discover.contact", { email: SiteConfig.email.contact })}</p>
        </section>
      </main>
    </div>
  );
}
