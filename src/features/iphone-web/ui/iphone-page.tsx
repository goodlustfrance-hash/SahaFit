import Link from "next/link";
import Image from "next/image";
import { CircleCheck, Compass, Crown, Download, Dumbbell, Info, LocateFixed, Monitor, Share, Sparkles, SquarePlus, UserCheck } from "lucide-react";

import { iphonePageTexts } from "../i18n/iphone-page-texts";
import { HomeScreenStatusCard } from "./home-screen-status-card";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { DownloadPageVisitor, HomeBoundVisitor } from "@/features/android-app/model/visitor";

import { paths } from "@/shared/constants/paths";

export interface IphonePageProps {
  locale: string;
  /**
   * Never "ios-app" nor "galaxy-app": the route sends the iPhone app (Apple guideline 3.1.1) and the Galaxy Store build
   * (Samsung rules 1.2.8 and 3.2.2) home before rendering anything.
   */
  visitor: Exclude<DownloadPageVisitor, HomeBoundVisitor>;
  /** A signed-in member opens SahaFit, a visitor creates an account. */
  signedIn: boolean;
}

const eyebrow = "text-xs font-bold uppercase tracking-[0.18em] text-amber-400 sm:text-sm";
const sectionTitle = "text-xl font-black uppercase tracking-tight sm:text-2xl";
const card = "rounded-2xl border border-white/10 bg-white/[0.04] p-4";
const goldButton =
  "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 px-6 text-lg font-black uppercase tracking-wide text-amber-950 !no-underline shadow-[0_18px_40px_-14px_rgba(245,158,11,0.8)] transition-transform hover:scale-[1.02] active:scale-[0.98] rtl:bg-gradient-to-l";
const outlineButton =
  "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full border-2 border-amber-400/50 px-6 text-base font-bold text-amber-200 !no-underline transition hover:bg-amber-400/10";

function Feature({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className={`${card} flex gap-3`}>
      <span aria-hidden className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <h3 className="font-bold text-[#f7f1e8]">{title}</h3>
        <div className="mt-1 space-y-2 text-sm leading-relaxed text-[#f7f1e8]/70">{children}</div>
      </div>
    </div>
  );
}

function Note({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm leading-relaxed text-[#f7f1e8]/75">
      <Icon aria-hidden className="mt-0.5 h-4 w-4 flex-none text-amber-400" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/**
 * saha-fit.com/iphone: SahaFit on an iPhone through Safari, added to the home screen, while there is no App Store app.
 * The four steps as Safari and iOS show them, what works there, where Premium is bought (on the site), and the one
 * limit of a web app (GPS stops when the screen locks). Only the browser knows whether SahaFit already runs from its
 * icon or sits in an app's built-in browser: a small client card says so above the steps. In the brand's night and gold
 * whatever the theme, like saha-fit.com/android; rendered on the server, and never in the iPhone app (Apple guideline
 * 3.1.1: no way to pay outside the App Store).
 */
export function IphonePage({ locale, visitor, signedIn }: IphonePageProps) {
  const t = iphonePageTexts(locale);
  const steps: Array<[LucideIcon, string, string]> = [
    [Compass, t.step_open_title, t.step_open_text],
    [Share, t.step_share_title, t.step_share_text],
    [SquarePlus, t.step_add_title, t.step_add_text],
    [CircleCheck, t.step_confirm_title, t.step_confirm_text],
  ];

  return (
    <div className="overflow-x-clip break-words bg-[#0b0a09] text-[#f7f1e8] [color-scheme:dark]">
      <section className="relative isolate px-4 pb-10 pt-8 sm:px-8 sm:pt-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 bg-[radial-gradient(60%_60%_at_50%_0%,rgba(245,158,11,0.28),transparent)]"
        />
        <div className="mx-auto max-w-2xl text-center">
          <Image alt="SahaFit" className="mx-auto mb-4 h-auto w-40 sm:w-48" height={884} priority src="/sahafit-logo-splash.png" width={1024} />
          <p className={eyebrow}>{t.eyebrow}</p>
          <h1 className="mt-2 text-balance text-3xl font-black uppercase leading-[1.05] tracking-tight sm:text-5xl">{t.title}</h1>
          <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-[#f7f1e8]/75">{t.subtitle}</p>
        </div>

        <div className="mx-auto mt-8 max-w-xl space-y-4">
          {/* Only these texts reach the browser */}
          <HomeScreenStatusCard
            homeHref={`/${locale}`}
            texts={{
              installed_title: t.installed_title,
              installed_text: t.installed_text,
              open_button: t.open_button,
              other_browser_title: t.other_browser_title,
              other_browser_text: t.other_browser_text,
              copy_button: t.copy_button,
              copied: t.copied,
            }}
          />
          {visitor === "desktop" && <Note icon={Monitor}>{t.desktop_note}</Note>}
          {/* Not inside the Android app, which already has the GPS that keeps going with the screen off */}
          {visitor === "android" && (
            <Note icon={Download}>
              <p>{t.android_note}</p>
              <Link className="mt-1 inline-block font-semibold text-amber-300 underline" href={`/${locale}${paths.androidApp}`}>
                {t.android_link}
              </Link>
            </Note>
          )}
        </div>
      </section>

      <main className="mx-auto max-w-3xl space-y-12 px-4 pb-14 sm:px-8">
        <section aria-labelledby="iphone-steps" className="scroll-mt-24" id="etapes">
          <h2 className={sectionTitle} id="iphone-steps">
            {t.steps_title}
          </h2>
          <p className="mt-1 text-sm text-[#f7f1e8]/65">{t.steps_intro}</p>
          <ol className="mt-4 space-y-3">
            {steps.map(([Icon, title, text], index) => (
              <li className={`${card} flex gap-3`} key={title}>
                <span
                  aria-hidden
                  className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-500 text-base font-black text-amber-950"
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="flex items-start gap-2 font-bold text-[#f7f1e8]">
                    <Icon aria-hidden className="mt-0.5 h-5 w-5 flex-none text-amber-300" />
                    <span className="min-w-0">{title}</span>
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#f7f1e8]/70">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="iphone-what">
          <h2 className={sectionTitle} id="iphone-what">
            {t.what_title}
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Feature icon={Dumbbell} title={t.what_sessions_title}>
              <p>{t.what_sessions_text}</p>
            </Feature>
            <Feature icon={Sparkles} title={t.what_ai_title}>
              <p>{t.what_ai_text}</p>
            </Feature>
            <Feature icon={UserCheck} title={t.what_account_title}>
              <p>{t.what_account_text}</p>
            </Feature>
            <Feature icon={Crown} title={t.what_premium_title}>
              <p>{t.what_premium_text}</p>
            </Feature>
          </div>
          <div className="mt-3">
            <Feature icon={LocateFixed} title={t.run_title}>
              <p>{t.run_text}</p>
            </Feature>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {signedIn ? (
            <Link className={goldButton} href={`/${locale}`}>
              {t.open_button}
            </Link>
          ) : (
            <Link className={goldButton} href={`/${locale}/${paths.signUp}`}>
              {t.start_button}
            </Link>
          )}
          <Link className={outlineButton} href={`/${locale}/abonnement`}>
            <Crown aria-hidden className="h-5 w-5 flex-none" />
            {t.plans_button}
          </Link>
        </section>

        <section aria-labelledby="iphone-app-store">
          <Note icon={Info}>
            <h2 className="font-bold text-[#f7f1e8]" id="iphone-app-store">
              {t.app_store_title}
            </h2>
            <p className="mt-1">{t.app_store_text}</p>
          </Note>
        </section>
      </main>
    </div>
  );
}
