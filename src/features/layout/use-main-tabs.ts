"use client";

import { usePathname } from "next/navigation";
import { Footprints, Grid, Hammer, Home, PersonStanding, ShieldCheck, Swords } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import type { LucideIcon } from "lucide-react";

import { paths } from "@/shared/constants/paths";
import { isRunningPath, runningHref } from "@/features/running/ui/running-paths";
import { isHiitPath } from "@/features/hiit/hiit-paths";
import { useIsAdmin } from "@/features/auth/lib/auth-client";

export interface MainTab {
  id: "home" | "programs" | "running" | "combat" | "pilates" | "tools" | "admin";
  label: string;
  /** Shorter label for the phone's bottom bar, when the full one does not fit its slot */
  shortLabel?: string;
  href: string;
  icon: LucideIcon;
  description: string;
  isActive: boolean;
}

const isWorkoutBuilderPath = (pathname: string) => /^(\/[a-z]{2}(-[A-Z]{2})?)?\/seance\/?$/.test(pathname);
// The Pilates page and its anchors, not a page whose name only starts with "pilates"
const isPilatesPath = (pathname: string) => /^(\/[a-z]{2}(-[A-Z]{2})?)?\/pilates(\/|$)/.test(pathname);

/**
 * The app's main sections, shared by the bottom bar (phones, the store app) and the side menu (computers): one tab
 * lit at a time, the admin tab for administrators only.
 */
export function useMainTabs(): MainTab[] {
  const pathname = usePathname();
  const t = useI18n();
  const locale = useCurrentLocale();
  // Guided rounds live under /tools but belong to the Combat tab: only one tab is active at a time
  const isBagRounds = pathname.includes("/tools/bag-rounds");
  // Only administrators get the admin tab; the session is known in the browser only, so it appears after loading
  const isAdmin = useIsAdmin();

  return [
    {
      // The home page presents every service; the workout builder (/seance) is its first card and stays under this tab
      id: "home",
      label: t("bottom_navigation.home"),
      href: `/${locale}`,
      icon: Home,
      description: t("bottom_navigation.home_tooltip"),
      isActive: pathname === paths.root || pathname === `/${locale}` || isWorkoutBuilderPath(pathname),
    },
    {
      id: "programs",
      label: t("bottom_navigation.programs"),
      href: `${paths.programs}`,
      icon: Grid,
      description: t("bottom_navigation.programs_tooltip"),
      isActive: pathname.includes(paths.programs),
    },
    {
      id: "running",
      label: t("running.nav.tab"),
      href: runningHref(locale),
      icon: Footprints,
      description: t("running.nav.tab_tooltip"),
      isActive: isRunningPath(pathname),
    },
    {
      id: "combat",
      label: t("combat.tab"),
      href: `/${locale}/combat`,
      icon: Swords,
      description: t("combat.tab_tooltip"),
      isActive: pathname.includes("/combat") || isBagRounds,
    },
    {
      id: "pilates",
      label: t("pilates.tab"),
      href: `/${locale}/pilates`,
      icon: PersonStanding,
      description: t("pilates.tab_tooltip"),
      isActive: isPilatesPath(pathname),
    },
    {
      id: "tools",
      label: t("bottom_navigation.tools"),
      shortLabel: t("bottom_navigation.tools_short"),
      href: `/${locale}/tools`,
      icon: Hammer,
      description: t("bottom_navigation.tools_tooltip"),
      // The HIIT timer is entered from the Tools page: its tab stays lit there
      isActive: (pathname.includes("/tools") && !isBagRounds) || isHiitPath(pathname),
    },
    ...(isAdmin
      ? [
          {
            id: "admin" as const,
            label: "Admin",
            href: `/${locale}/admin/dashboard`,
            icon: ShieldCheck,
            description: "Administration : inscrits, vidéos, photos, programmes",
            // The admin area has its own layout, without this bar: the tab is never the current page here
            isActive: false,
          },
        ]
      : []),
  ];
}
