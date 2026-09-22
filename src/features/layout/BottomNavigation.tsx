"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Dumbbell, Grid, Hammer, Activity, Trophy, Share2, Swords } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { cn } from "@/shared/lib/utils";
import { paths } from "@/shared/constants/paths";

export function BottomNavigation() {
  const pathname = usePathname();
  const t = useI18n();
  const locale = useCurrentLocale();

  const tabs = [
    {
      id: "workout-builder",
      label: t("bottom_navigation.workouts"),
      shortLabel: t("bottom_navigation.workouts"),
      mobileLabel: t("bottom_navigation.workouts"),
      href: paths.root,
      icon: Dumbbell,
      emoji: "SahaFitHappy.png",
      description: t("bottom_navigation.workouts_tooltip"),
      isActive: pathname === paths.root || pathname === `/${locale}`,
    },
    {
      id: "programs",
      label: t("bottom_navigation.programs"),
      shortLabel: t("bottom_navigation.programs"),
      mobileLabel: t("bottom_navigation.programs"),
      href: `${paths.programs}`,
      icon: Grid,
      emoji: "SahaFitSwag.png",
      description: t("bottom_navigation.programs_tooltip"),
      isActive: pathname.includes(paths.programs),
    },
    {
      id: "combat",
      label: t("combat.tab"),
      shortLabel: t("combat.tab"),
      mobileLabel: t("combat.tab"),
      href: `/${locale}/combat`,
      icon: Swords,
      description: t("combat.tab_tooltip"),
      isActive: pathname.includes("/combat") || pathname.includes("/tools/bag-rounds"),
    },
    {
      id: "statistics",
      label: t("bottom_navigation.statistics"),
      shortLabel: t("bottom_navigation.statistics"),
      mobileLabel: t("bottom_navigation.statistics"),
      href: `/${locale}/statistics`,
      icon: Activity,
      emoji: "SahaFitBiceps.png",
      description: t("bottom_navigation.statistics_tooltip"),
      isActive: pathname.includes("/statistics"),
    },
    {
      id: "tools",
      label: t("bottom_navigation.tools"),
      shortLabel: t("bottom_navigation.tools"),
      mobileLabel: t("bottom_navigation.tools"),
      href: `/${locale}/tools`,
      icon: Hammer,
      description: t("bottom_navigation.tools_tooltip"),
      isActive: pathname.includes("/tools"),
    },
    {
      id: "leaderboard",
      label: t("bottom_navigation.leaderboard"),
      shortLabel: t("bottom_navigation.leaderboard"),
      mobileLabel: t("bottom_navigation.leaderboard"),
      href: `/${locale}${paths.leaderboard}`,
      icon: Trophy,
      description: t("bottom_navigation.leaderboard_tooltip"),
      isActive: pathname.includes(paths.leaderboard),
      // Seven tabs do not fit on a phone: the leaderboard stays reachable from the statistics page
      hideOnMobile: true,
    },
    {
      id: "share",
      label: t("bottom_navigation_share.label"),
      shortLabel: t("bottom_navigation_share.label"),
      mobileLabel: t("bottom_navigation_share.label"),
      href: `/${locale}/share`,
      icon: Share2,
      description: t("bottom_navigation_share.tooltip"),
      isActive: pathname.includes("/share"),
    },
  ];

  return (
    // Docked to the viewport at every width, so the content scrolls under it instead of the
    // nav sitting at the end of the document. `left-1/2 -translate-x-1/2 w-full max-w-3xl`
    // keeps it aligned with the app shell's centred card rather than spanning the whole
    // desktop viewport, ad columns included.
    <nav className="fixed bottom-0 left-1/2 z-40 w-full max-w-3xl -translate-x-1/2 bg-white/90 dark:bg-[#232324]/90 backdrop-blur-xl border-t border-[#f59e0b]/15 dark:border-slate-700/50">
      {/* Subtle background gradient */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#f59e0b]/3 via-transparent to-[#fbbf24]/3 pointer-events-none" />

      <div className="relative sm:px-3 py-2">
        <div className="flex justify-center items-center sm:gap-2 max-w-full mx-auto">
          {tabs.map((tab) => {
            const isActive = tab.isActive;
            const IconComponent = tab.icon;

            return (
              <Link
                className={cn(
                  "group relative flex flex-col items-center gap-0.5 sm:gap-1 flex-1 min-w-0 px-1 sm:px-4 py-1 rounded-2xl transition-all duration-300 ease-out",
                  "hideOnMobile" in tab && tab.hideOnMobile && "max-sm:hidden",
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
                      "relative flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full transition-all duration-300 ease-out",
                      isActive
                          ? "bg-gradient-to-br from-[#f59e0b] to-[#fbbf24] text-white scale-110"
                          : "text-gray-500 dark:text-gray-400 group-hover:text-gray-700 dark:group-hover:text-gray-300",
                    )}
                  >
                    <IconComponent size={isActive ? 15 : 13} strokeWidth={isActive ? 2.5 : 2} />
                  </div>
                </div>

                {/* Label - responsive text */}
                <span
                  className={cn(
                    "text-[9px] sm:text-xs font-semibold transition-all duration-300 ease-out leading-tight truncate max-w-full text-center",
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
