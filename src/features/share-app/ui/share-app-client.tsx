"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { Check, Copy, Download, MessageCircle, Share2, Smartphone } from "lucide-react";
import { useI18n } from "locales/client";

import { useIsNativeApp } from "@/shared/lib/native/use-native-app";
import { SiteConfig } from "@/shared/config/site-config";

// Only for Android browsers: its texts are never downloaded on an iPhone, a computer or in the apps
const AndroidAppRecommendation = dynamic(
  () => import("@/features/android-app/ui/android-app-recommendation").then((module) => module.AndroidAppRecommendation),
  { ssr: false },
);

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Platform = "ios" | "android" | "desktop";

const detectPlatform = (): Platform => {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
};

/** Installed: the home-screen web app. */
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

interface ShareAppClientProps {
  /** The request comes from the iPhone or Android app (its user agent, read by the server). */
  inApp: boolean;
}

/**
 * Share SahaFit and install it. On an Android phone's browser the Android app (an APK from saha-fit.com/android) comes
 * first, the web app being the other option: in Chrome the GPS stops with the screen. Inside the apps, nothing to install:
 * the install section (its texts are the website's, "without any app store") is left out and only the sharing stays.
 */
export function ShareAppClient({ inApp }: ShareAppClientProps) {
  const t = useI18n();
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<Platform>("desktop");
  const [installed, setInstalled] = useState(false);
  // The server already knows the apps by their user agent, so a full load (a language change reloads the page) never
  // sends the install section to them; Capacitor covers an app that would arrive without it
  const nativeApp = useIsNativeApp() || inApp;
  const [installing, setInstalling] = useState(false);
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);

  const url = SiteConfig.prodUrl;
  const text = t("share_app.share_text");

  useEffect(() => {
    setPlatform(detectPlatform());
    setInstalled(isStandalone());
    setCanNativeShare(typeof navigator.share === "function");

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    setInstalling(true);
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") setInstalled(true);
    setInstallPrompt(null);
    setInstalling(false);
  };

  const handleShare = async () => {
    try {
      await navigator.share({ title: "SahaFit", text, url });
    } catch {
      // The user closed the share sheet: nothing to do
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(t("share_app.copy_link"), url);
    }
  };

  const primaryButton =
    "flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-5 py-3 text-base font-bold text-amber-950 shadow-md transition hover:brightness-105 disabled:opacity-60";
  const secondaryButton =
    "flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/50 px-5 py-3 text-base font-semibold text-amber-700 transition hover:bg-amber-500/10 dark:text-amber-300";
  const card = "rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800/60";

  return (
    <main className="mx-auto w-full max-w-2xl px-3 py-6 sm:px-6">
      <div className="mb-6 flex flex-col items-center text-center">
        <Image alt="SahaFit" className="mb-3 w-[55vw] max-w-[260px]" height={884} priority src="/sahafit-logo-splash.png" width={1024} />
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t("share_app.title")}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("share_app.subtitle")}</p>
      </div>

      {platform === "android" && !nativeApp && <AndroidAppRecommendation />}

      {!nativeApp && (
        <section className={`${card} mb-5`}>
          <h2 className="mb-1 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <Smartphone className="h-5 w-5 text-amber-500" />
            {t("share_app.install_title")}
          </h2>
          <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">{t("share_app.install_subtitle")}</p>

          {installed ? (
            <p className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
              <Check className="h-5 w-5" />
              {t("share_app.installed")}
            </p>
          ) : (
            <>
              <button className={primaryButton} disabled={!installPrompt || installing} onClick={handleInstall} type="button">
                <Download className="h-5 w-5" />
                {installing ? t("share_app.installing") : t("share_app.install_button")}
              </button>
              <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {platform === "ios" && t("share_app.ios_steps")}
                {platform === "android" && t("share_app.android_steps")}
                {platform === "desktop" && t("share_app.desktop_steps")}
              </p>
            </>
          )}
        </section>
      )}

      <section className={card}>
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
          <Share2 className="h-5 w-5 text-amber-500" />
          {t("share_app.share_button")}
        </h2>
        <div className="space-y-3">
          {canNativeShare && (
            <button className={primaryButton} onClick={handleShare} type="button">
              <Share2 className="h-5 w-5" />
              {t("share_app.share_button")}
            </button>
          )}
          <a
            className={`${secondaryButton} !no-underline`}
            href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}
            rel="noopener noreferrer"
            target="_blank"
          >
            <MessageCircle className="h-5 w-5" />
            {t("share_app.whatsapp")}
          </a>
          <button className={secondaryButton} onClick={handleCopy} type="button">
            {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
            {copied ? t("share_app.copied") : t("share_app.copy_link")}
          </button>
          <p className="text-center text-xs text-slate-500 dark:text-slate-400">{url}</p>
        </div>
      </section>
    </main>
  );
}
