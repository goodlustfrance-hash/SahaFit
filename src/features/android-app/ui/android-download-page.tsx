import Image from "next/image";
import {
  AudioLines,
  BatteryCharging,
  BellRing,
  Clock,
  CloudOff,
  Download,
  Info,
  LocateFixed,
  MapPin,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from "lucide-react";

import { fillText } from "../i18n/fill-text";
import { androidPageTexts } from "../i18n/android-page-texts";
import { InstalledAppPanel } from "./installed-app-panel";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { DownloadPageVisitor, HomeBoundVisitor } from "../model/visitor";
import type { AndroidRelease } from "../model/latest-release";
import type { AndroidPageTexts } from "../i18n/android-page.fr";

import { paths } from "@/shared/constants/paths";

export interface AndroidDownloadPageProps {
  locale: string;
  /** The published release, null while nothing is published ("coming soon") or when the store could not be read. */
  release: AndroidRelease | null;
  /** The store could not be read this time: "try again" instead of "coming soon" (a release is probably published). */
  unavailable?: boolean;
  /** Never "ios-app" nor "galaxy-app": the route sends the iPhone app and the Galaxy Store build home before rendering anything. */
  visitor: Exclude<DownloadPageVisitor, HomeBoundVisitor>;
}

const eyebrow = "text-xs font-bold uppercase tracking-[0.18em] text-amber-400 sm:text-sm";
const sectionTitle = "text-xl font-black uppercase tracking-tight sm:text-2xl";
const card = "rounded-2xl border border-white/10 bg-white/[0.04] p-4";
const goldCard =
  "rounded-3xl border border-amber-400/30 bg-gradient-to-br from-[#2a1d10] via-[#17120d] to-[#0f0c0a] p-5 shadow-[0_30px_60px_-30px_rgba(245,158,11,0.45)] rtl:bg-gradient-to-bl";
const goldButton =
  "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 px-6 text-lg font-black uppercase tracking-wide text-amber-950 !no-underline shadow-[0_18px_40px_-14px_rgba(245,158,11,0.8)] transition-transform hover:scale-[1.02] active:scale-[0.98] rtl:bg-gradient-to-l";

function apkSize(bytes: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "unit", unit: "megabyte", maximumFractionDigits: 1 }).format(bytes / 1024 / 1024);
}

function publishedDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Europe/Paris" }).format(new Date(iso));
}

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

/** The download, with the version, the size, the date and the fingerprints to check the file against. */
function DownloadCard({ release, locale, t }: { release: AndroidRelease; locale: string; t: AndroidPageTexts }) {
  return (
    <div className={goldCard}>
      {/* Through the API: a link shared or kept open still gives the newest version */}
      <a className={goldButton} href={`/api/android/apk?locale=${encodeURIComponent(locale)}`} rel="nofollow">
        <Download aria-hidden className="h-6 w-6 flex-none" />
        {t.download_button}
      </a>
      <p className="mt-3 text-center text-sm font-medium text-[#f7f1e8]/80">
        {fillText(t.download_details, {
          version: release.versionName,
          size: apkSize(release.size, locale),
          date: publishedDate(release.publishedAt, locale),
        })}
      </p>
      <p className="mt-1 text-center text-xs leading-relaxed text-[#f7f1e8]/55">{t.download_note}</p>
      <details className="group mt-4 rounded-2xl border border-white/10 bg-black/30 px-4 py-3">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-amber-300 [&::-webkit-details-marker]:hidden">
          <ShieldCheck aria-hidden className="h-4 w-4 flex-none" />
          {t.signature_title}
        </summary>
        <p className="mt-2 text-xs leading-relaxed text-[#f7f1e8]/65">{t.signature_text}</p>
        <dl className="mt-3 space-y-3 text-xs">
          <div>
            <dt className="font-semibold text-[#f7f1e8]/80">{t.certificate_label}</dt>
            <dd className="mt-1 break-all font-mono text-[11px] leading-relaxed text-[#f7f1e8]/70" dir="ltr">
              {release.certSha256}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-[#f7f1e8]/80">{t.file_label}</dt>
            <dd className="mt-1 break-all font-mono text-[11px] leading-relaxed text-[#f7f1e8]/70" dir="ltr">
              {release.sha256}
            </dd>
          </div>
        </dl>
      </details>
    </div>
  );
}

/** Nothing published yet: the web app from Chrome in the meantime (not on an iPhone, where Chrome is not the way). */
function ComingSoonCard({ visitor, t }: { visitor: AndroidDownloadPageProps["visitor"]; t: AndroidPageTexts }) {
  return (
    <div className={`${goldCard} text-center`}>
      <p className="flex items-center justify-center gap-2 text-lg font-black uppercase tracking-wide text-amber-300">
        <Clock aria-hidden className="h-5 w-5 flex-none" />
        {t.soon_title}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-[#f7f1e8]/80">{t.soon_text}</p>
      {visitor !== "iphone" && <p className="mt-4 rounded-2xl bg-black/30 px-4 py-3 text-sm leading-relaxed text-[#f7f1e8]/75">{t.soon_web_app}</p>}
    </div>
  );
}

/** The store did not answer this time: the page again in a minute, not "coming soon". */
function UnavailableCard({ locale, t }: { locale: string; t: AndroidPageTexts }) {
  return (
    <div className={`${goldCard} text-center`}>
      <p className="flex items-center justify-center gap-2 text-lg font-black uppercase tracking-wide text-amber-300">
        <CloudOff aria-hidden className="h-5 w-5 flex-none" />
        {t.unavailable_title}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-[#f7f1e8]/80">{t.unavailable_text}</p>
      <a
        className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-full border-2 border-amber-400/50 px-6 text-base font-bold text-amber-200 !no-underline transition hover:bg-amber-400/10"
        href={`/${locale}${paths.androidApp}`}
        rel="nofollow"
      >
        <RefreshCw aria-hidden className="h-5 w-5 flex-none" />
        {t.retry_button}
      </a>
    </div>
  );
}

function Note({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <p className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm leading-relaxed text-[#f7f1e8]/75">
      <Icon aria-hidden className="mt-0.5 h-4 w-4 flex-none text-amber-400" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/**
 * saha-fit.com/android: the Android app, an APK downloaded from the site (there is no Google Play listing). Why the app
 * (GPS with the screen off, notifications, natural voice), the download, the install steps as Chrome and Android show
 * them, the settings that keep a run going, and the updates. Inside the Android app: its installed version and the
 * update check instead of the download. In the brand's night and gold whatever the theme; rendered on the server.
 */
export function AndroidDownloadPage({ locale, release, unavailable = false, visitor }: AndroidDownloadPageProps) {
  const t = androidPageTexts(locale);
  const inApp = visitor === "android-app";
  const steps: Array<[string, string]> = [
    [t.step_download_title, t.step_download_text],
    [t.step_open_title, t.step_open_text],
    [t.step_allow_title, t.step_allow_text],
    [t.step_protect_title, t.step_protect_text],
    [t.step_signin_title, t.step_signin_text],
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
          {!inApp && <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-[#f7f1e8]/75">{t.subtitle}</p>}
        </div>

        <div className="mx-auto mt-8 max-w-xl space-y-4">
          {visitor === "iphone" && (
            <Note icon={Smartphone}>
              {t.iphone_note}{" "}
              <a className="font-semibold text-amber-300 underline" href={`/${locale}${paths.iphone}`}>
                {t.iphone_link}
              </a>
            </Note>
          )}
          {inApp && <InstalledAppPanel release={release} />}
          {!inApp &&
            (release ? (
              <DownloadCard locale={locale} release={release} t={t} />
            ) : unavailable ? (
              <UnavailableCard locale={locale} t={t} />
            ) : (
              <ComingSoonCard t={t} visitor={visitor} />
            ))}
          {visitor === "desktop" && release && <Note icon={Monitor}>{t.desktop_note}</Note>}
        </div>
      </section>

      <main className="mx-auto max-w-3xl space-y-12 px-4 pb-14 sm:px-8">
        {!inApp && (
          <section aria-labelledby="android-why">
            <h2 className={sectionTitle} id="android-why">
              {t.why_title}
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Feature icon={LocateFixed} title={t.why_gps_title}>
                <p>{t.why_gps_text}</p>
              </Feature>
              <Feature icon={BellRing} title={t.why_notifications_title}>
                <p>{t.why_notifications_text}</p>
              </Feature>
              <Feature icon={AudioLines} title={t.why_voice_title}>
                <p>{t.why_voice_text}</p>
              </Feature>
              <Feature icon={UserCheck} title={t.why_account_title}>
                <p>{t.why_account_text}</p>
              </Feature>
            </div>
          </section>
        )}

        {!inApp && release && (
          <section aria-labelledby="android-install">
            <h2 className={sectionTitle} id="android-install">
              {t.install_title}
            </h2>
            <p className="mt-1 text-sm text-[#f7f1e8]/65">{t.install_intro}</p>
            <ol className="mt-4 space-y-3">
              {steps.map(([title, text], index) => (
                <li className={`${card} flex gap-3`} key={title}>
                  <span
                    aria-hidden
                    className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-500 text-base font-black text-amber-950"
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-bold text-[#f7f1e8]">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#f7f1e8]/70">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-4">
              <Note icon={Info}>{t.play_copy_note}</Note>
            </div>
          </section>
        )}

        {/* Samsung's Auto Blocker, on out of the box on Galaxy phones sold with One UI 6.1.1 or later (an updated phone
            keeps its setting), lets only authorised sources such as the Galaxy Store and Google Play install or update
            apps: the site's APK and its updates are blocked while it is on. Said neutrally, the way Samsung's own help
            says it (its advice to keep it on included), and left to the member's choice. Inside the app too, even when
            no release can be read: its updates hit the same block */}
        {(inApp || release) && (
          <section aria-labelledby="android-samsung" className="scroll-mt-24" id="samsung">
            <h2 className={sectionTitle} id="android-samsung">
              {t.samsung_title}
            </h2>
            <div className="mt-4">
              <Feature icon={ShieldCheck} title={t.samsung_blocker_title}>
                <p>{t.samsung_text}</p>
                <p>{t.samsung_setting_text}</p>
                <p className="text-[#f7f1e8]/60">{t.samsung_choice_text}</p>
              </Feature>
            </div>
          </section>
        )}

        {(inApp || release) && (
          <section aria-labelledby="android-after">
            <h2 className={sectionTitle} id="android-after">
              {t.after_title}
            </h2>
            <p className="mt-1 text-sm text-[#f7f1e8]/65">{t.after_intro}</p>
            <div className="mt-4 grid grid-cols-1 gap-3">
              <Feature icon={BatteryCharging} title={t.after_battery_title}>
                <p>{t.after_battery_text}</p>
                <p className="text-[#f7f1e8]/60">{t.after_samsung_text}</p>
              </Feature>
              <Feature icon={MapPin} title={t.after_location_title}>
                <p>{t.after_location_text}</p>
              </Feature>
            </div>
          </section>
        )}

        {(inApp || release) && (
          <section aria-labelledby="android-updates">
            <h2 className={sectionTitle} id="android-updates">
              {t.updates_title}
            </h2>
            <div className="mt-4">
              <Note icon={RefreshCw}>{t.updates_text}</Note>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
