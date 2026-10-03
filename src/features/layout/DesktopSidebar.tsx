"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Activity, Crown, Dumbbell, Footprints, Share2, User } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";
import Logo from "@public/sahafit-icon.png";

import { useMainTabs } from "./use-main-tabs";

import type { ReactNode } from "react";

import { cn } from "@/shared/lib/utils";
import { runningHistoryHref } from "@/features/running/ui/running-paths";
import { CoachAvatar } from "@/features/ai-coach/ui/coach-avatar";

const itemClass =
  "group flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500";

/**
 * The menu of computers (from 1024 px): the same sections as the bottom bar of phones, then the shortcuts of the
 * profile menu and the main action. Kept in view while the page scrolls.
 */
export function DesktopSidebar() {
  const tabs = useMainTabs();
  const t = useI18n();
  const locale = useCurrentLocale();
  const pathname = usePathname();

  const shortcuts: { href: string; label: string; icon: ReactNode }[] = [
    { href: `/${locale}/ai-coach`, label: t("ai_coach.title"), icon: <CoachAvatar className="h-6 w-6" size={24} /> },
    { href: `/${locale}/statistics`, label: t("bottom_navigation.statistics"), icon: <Activity aria-hidden className="h-5 w-5" /> },
    { href: runningHistoryHref(locale), label: t("running.nav.my_runs"), icon: <Footprints aria-hidden className="h-5 w-5" /> },
    { href: `/${locale}/abonnement`, label: t("billing.current.title"), icon: <Crown aria-hidden className="h-5 w-5" /> },
    { href: `/${locale}/profile`, label: t("commons.profile"), icon: <User aria-hidden className="h-5 w-5" /> },
    { href: `/${locale}/share`, label: t("bottom_navigation_share.label"), icon: <Share2 aria-hidden className="h-5 w-5" /> },
  ];

  return (
    <aside className="sticky top-0 hidden h-screen w-64 flex-none flex-col border-e border-slate-200 bg-white px-3 py-4 lg:flex xl:w-72 dark:border-slate-800 dark:bg-black">
      <Link
        aria-label="SahaFit"
        className="group mx-1 flex items-center gap-3 rounded-2xl px-2 py-1.5 transition-colors hover:bg-amber-400/10"
        href={`/${locale}`}
      >
        <Image
          alt=""
          className="h-11 w-11 flex-none rounded-xl shadow-sm ring-1 ring-amber-400/40 transition-transform duration-200 group-hover:scale-105"
          height={44}
          priority
          src={Logo}
          width={44}
        />
        <span className="flex min-w-0 flex-col leading-none">
          <span className="truncate bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300 bg-clip-text text-xl font-black tracking-tight text-transparent">
            SahaFit
          </span>
          <span className="mt-1 truncate text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-amber-100/60">
            Premium Fitness
          </span>
        </span>
      </Link>

      <nav aria-label="SahaFit" className="mt-6 flex min-h-0 flex-1 flex-col overflow-y-auto">
        <ul className="space-y-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <li key={tab.id}>
                <Link
                  aria-current={tab.isActive ? "page" : undefined}
                  className={cn(
                    itemClass,
                    "text-base",
                    tab.isActive
                      ? "bg-gradient-to-r from-amber-500/15 to-amber-400/5 text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300 rtl:bg-gradient-to-l"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5",
                  )}
                  href={tab.href}
                  title={tab.description}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 flex-none items-center justify-center rounded-xl transition-colors",
                      tab.isActive
                        ? "bg-gradient-to-br from-[#f59e0b] to-[#fbbf24] text-white shadow-md shadow-amber-500/30"
                        : "bg-slate-100 text-slate-500 group-hover:text-slate-800 dark:bg-white/5 dark:text-slate-400 dark:group-hover:text-slate-100",
                    )}
                  >
                    <Icon aria-hidden className="h-5 w-5" strokeWidth={tab.isActive ? 2.5 : 2} />
                  </span>
                  <span className="truncate">{tab.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        <p className="mb-1 mt-6 px-3 text-xs font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">{t("home.more_title")}</p>
        <ul className="space-y-0.5">
          {shortcuts.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    itemClass,
                    active
                      ? "bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100",
                  )}
                  href={item.href}
                >
                  <span className="flex h-7 w-7 flex-none items-center justify-center text-amber-500 dark:text-amber-400">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* The main action, always at hand */}
      <Link
        className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-4 text-sm font-black text-amber-950 shadow-lg shadow-amber-500/25 transition hover:brightness-105 active:scale-[0.98] rtl:bg-gradient-to-l"
        href={`/${locale}/seance`}
      >
        <Dumbbell aria-hidden className="h-5 w-5" />
        {t("home.hero_cta")}
      </Link>
    </aside>
  );
}
