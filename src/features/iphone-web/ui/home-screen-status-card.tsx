"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Check, CircleCheck, Compass, Copy } from "lucide-react";

import { homeScreenStatus } from "../model/home-screen-status";

import type { HomeScreenStatus } from "../model/home-screen-status";

export interface HomeScreenStatusTexts {
  installed_title: string;
  installed_text: string;
  open_button: string;
  other_browser_title: string;
  other_browser_text: string;
  copy_button: string;
  copied: string;
}

const STANDALONE = "(display-mode: standalone)";

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(STANDALONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function currentStatus(): HomeScreenStatus {
  return homeScreenStatus({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone: window.matchMedia(STANDALONE).matches || (navigator as { standalone?: boolean }).standalone === true,
  });
}

const card = "rounded-3xl border p-5 text-center";
const button =
  "mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-bold !no-underline transition";

/**
 * What only the browser knows, above the steps: SahaFit already opened from its home-screen icon ("done"), or an
 * iPhone browser that cannot add it (another browser, an app's built-in browser) with the way to Safari. Nothing for
 * Safari itself, a computer or an Android phone, nor before hydration: the server's HTML stays the same for everyone.
 */
export function HomeScreenStatusCard({ homeHref, texts }: { homeHref: string; texts: HomeScreenStatusTexts }) {
  const status = useSyncExternalStore(subscribe, currentStatus, () => null);
  const [copied, setCopied] = useState(false);

  // "Lien copié !" for 2 seconds, then the button again
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = () => {
    void navigator.clipboard
      .writeText(window.location.href)
      .then(() => setCopied(true))
      .catch(() => setCopied(false));
  };

  if (status === "installed") {
    return (
      <div className={`${card} border-emerald-400/40 bg-emerald-500/10`} role="status">
        <p className="flex items-start justify-center gap-2 text-lg font-black uppercase tracking-wide text-emerald-300">
          <CircleCheck aria-hidden className="mt-1 h-5 w-5 flex-none" />
          {texts.installed_title}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[#f7f1e8]/80">{texts.installed_text}</p>
        <Link className={`${button} bg-emerald-400 text-emerald-950 hover:bg-emerald-300`} href={homeHref}>
          {texts.open_button}
        </Link>
      </div>
    );
  }

  if (status === "other-browser") {
    return (
      <div className={`${card} border-amber-400/40 bg-amber-400/10`} role="status">
        <p className="flex items-start justify-center gap-2 text-lg font-black uppercase tracking-wide text-amber-300">
          <Compass aria-hidden className="mt-1 h-5 w-5 flex-none" />
          {texts.other_browser_title}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[#f7f1e8]/80">{texts.other_browser_text}</p>
        {/* The address to select by hand, when this browser has no clipboard or refuses it (read on the client only: the
            server snapshot is null, so this card never renders on the server) */}
        <code className="mt-3 block select-all rounded-lg bg-white/10 px-3 py-2 font-mono text-sm text-amber-200 [overflow-wrap:anywhere]" dir="ltr">
          {window.location.host + window.location.pathname}
        </code>
        {"clipboard" in navigator && (
          <button className={`${button} border-2 border-amber-400/50 text-amber-200 hover:bg-amber-400/10`} onClick={copy} type="button">
            {copied ? <Check aria-hidden className="h-5 w-5 flex-none" /> : <Copy aria-hidden className="h-5 w-5 flex-none" />}
            {copied ? texts.copied : texts.copy_button}
          </button>
        )}
      </div>
    );
  }

  return null;
}
