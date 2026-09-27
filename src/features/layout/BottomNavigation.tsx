"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Footprints, Grid, Hammer, Home, ShieldCheck, Swords } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { cn } from "@/shared/lib/utils";
import { paths } from "@/shared/constants/paths";
import { isRunningPath, runningHref } from "@/features/running/ui/running-paths";
import { isHiitPath } from "@/features/hiit/hiit-paths";
import { useIsAdmin } from "@/features/auth/lib/auth-client";

const isWorkoutBuilderPath = (pathname: string) => /^(\/[a-z]{2}(-[A-Z]{2})?)?\/workout\/?$/.test(pathname);

export function BottomNavigation() {
  const pathname = usePathname();
  const t = useI18n();
  const locale = useCurrentLocale();
  // Guided rounds live under /tools but belong to the Combat tab: only one tab is active at a time
  const isBagRounds = pathname.includes("/tools/bag-rounds");
  // Only administrators get the sixth tab; the session is known in the browser only, so it appears after loading
  const isAdmin = useIsAdmin();

  const tabs = [
    {
      // The home page presents every service; the workout builder (/workout) is its first card and stays under this tab
      id: "home",
      label: t("bottom_navigation.home"),
      shortLabel: t("bottom_navigation.home"),
      mobileLabel: t("bottom_navigation.home"),
      href: `/${locale}`,
      icon: Home,
      emoji: "SahaFitHappy.png",
      description: t("bottom_navigation.home_tooltip"),
      isActive: pathname === paths.root || pathname === `/${locale}` || isWorkoutBuilderPath(pathname),
    },
    {
      id: "programs",
      label: t("bottom_navigation.programs"),
      shortLabel: t("bottom_navigation.programs"),
      mobileLabel: t("bottom_navigation.programs"),
      href: `${paths.programs}`,
      icon: Grid,
      emoji: "SahaFitBiceps.png",
      description: t("bottom_navigation.programs_tooltip"),
      isActive: pathname.includes(paths.programs),
    },
    {
      id: "running",
      label: t("running.nav.tab"),
      shortLabel: t("running.nav.tab"),
      mobileLabel: t("running.nav.tab"),
      href: runningHref(locale),
      icon: Footprints,
      description: t("running.nav.tab_tooltip"),
      isActive: isRunningPath(pathname),
    },
    {
      id: "combat",
      label: t("combat.tab"),
      shortLabel: t("combat.tab"),
      mobileLabel: t("combat.tab"),
      href: `/${locale}/combat`,
      icon: Swords,
      description: t("combat.tab_tooltip"),
      isActive: pathname.includes("/combat") || isBagRounds,
    },
    {
      id: "tools",
      label: t("bottom_navigation.tools"),
      shortLabel: t("bottom_navigation.tools"),
      mobileLabel: t("bottom_navigation.tools"),
      href: `/${locale}/tools`,
      icon: Hammer,
      description: t("bottom_navigation.tools_tooltip"),
      // The HIIT timer is entered from the Tools page: its tab stays lit there (one tab per module, no sixth tab)
      isActive: (pathname.includes("/tools") && !isBagRounds) || isHiitPath(pathname),
    },
    ...(isAdmin
      ? [
          {
            id: "admin",
            label: "Admin",
            shortLabel: "Admin",
            mobileLabel: "Admin",
            href: `/${locale}/admin/dashboard`,
            icon: ShieldCheck,
            description: "Administration : inscrits, vidéos, photos, programmes",
            // The admin area has its own layout, without this bar: the tab is never the current page here
            isActive: false,
          },
        ]
      : []),
  ];

  return (
    // Docked to the viewport at every width, so the content scrolls under it instead of the
    // nav sitting at the end of the document. `left-1/2 -translate-x-1/2 w-full max-w-3xl`
    // keeps it aligned with the app shell's centred card rather than spanning the whole
    // desktop viewport, ad columns included.
    // pb: the tabs stay above the iPhone home indicator in the installed app (viewport-fit=cover)
    <nav className="fixed bottom-0 left-1/2 z-40 w-full max-w-3xl -translate-x-1/2 bg-white/90 dark:bg-[#232324]/90 backdrop-blur-xl border-t border-[#f59e0b]/15 dark:border-slate-700/50 pb-[env(safe-area-inset-bottom)]">
      {/* Subtle background gradient */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#f59e0b]/3 via-transparent to-[#fbbf24]/3 pointer-events-none" />

      <div className="relative sm:px-3 py-2">
        <div className="flex justify-center items-center sm:gap-2 max-w-full mx-auto">
          {tabs.map((tab) => {
            const isActive = tab.isActive;
            const IconComponent = tab.icon;

            return (
              <Link
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "group relative flex flex-col items-center gap-0.5 sm:gap-1 flex-1 min-w-0 sm:px-4 py-1 rounded-2xl transition-all duration-300 ease-out",
                  tabs.length > 5 ? "px-0.5" : "px-1",
                  "hover:scale-105 active:scale-95",
                  isActive
                      ? "bg-gradient-to-br from-[#f59e0b]/8 to-[#fbbf24]/8 border border-[#f59e0b]/20"
                      : "hover:bg-gray-50/80 dark:hover:bg-slate-800/50",
                )}
                href={tab.href}
                key={tab.id}
              >
                {/* Active top indicator */}
                {isActive && (
                  <div
                    className={cn(
                      "absolute -top-0.5 left-1/2 transform -translate-x-1/2 w-4 sm:w-6 h-0.5 rounded-full",
                      "bg-gradient-to-r from-[#f59e0b] to-[#fbbf24]",
                    )}
                  />
                )}

                {/* Icon container */}
                <div className="relative flex items-center justify-center">
                  {/* Active glow effect */}
                  {isActive && (
                    <div
                      className={cn(
                        "absolute inset-0 rounded-full blur-sm scale-150",
                        "bg-gradient-to-br from-[#f59e0b]/15 to-[#fbbf24]/15",
                      )}
                    />
                  )}

                  {/* Main icon */}
                  <div
                    className={cn(
                      "relative flex items-center justify-center w-7 h-7 rounded-full transition-all duration-300 ease-out",
                      isActive
                          ? "bg-gradient-to-br from-[#f59e0b] to-[#fbbf24] text-white scale-110"
                          : "text-gray-500 dark:text-gray-400 group-hover:text-gray-700 dark:group-hover:text-gray-300",
                    )}
                  >
                    <IconComponent size={isActive ? 17 : 16} strokeWidth={isActive ? 2.5 : 2} />
                  </div>
                </div>

                {/* Label - responsive text */}
                <span
                  className={cn(
                    "sm:text-xs font-semibold transition-all duration-300 ease-out leading-tight truncate max-w-full text-center",
                    // Six tabs (admins) on a phone: a notch smaller so "Programmes" still fits
                    tabs.length > 5 ? "text-[10px] tracking-tight" : "text-[11px]",
                    isActive
                        ? "text-transparent bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] bg-clip-text"
                        : "text-gray-600 dark:text-gray-400 group-hover:text-gray-800 dark:group-hover:text-gray-200",
                  )}
                >
                  <span className="hidden sm:inline">{tab.shortLabel}</span>
                  <span className="inline sm:hidden">{tab.mobileLabel}</span>
                </span>

                {/* Hover tooltip - only on non-touch devices and larger screens */}
                <div
                  className={cn(
                    "absolute -top-10 left-1/2 transform -translate-x-1/2 px-2 py-1 bg-gray-900/90 text-white text-xs rounded-lg opacity-0 pointer-events-none transition-all duration-200 whitespace-nowrap z-50",
                    "after:content-[''] after:absolute after:top-full after:left-1/2 after:transform after:-translate-x-1/2 after:border-4 after:border-transparent after:border-t-gray-900/90",
                    "hidden sm:block sm:group-hover:opacity-100 sm:group-hover:-translate-y-1",
                  )}
                >
                  {tab.description}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
