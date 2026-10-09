"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Activity, Crown, Footprints, LogIn, LogOut, Share2, ShieldCheck, User, UserPlus } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";
import Logo from "@public/sahafit-icon.png";

import { LanguageSelector } from "@/widgets/language-selector/language-selector";
import { ThemeToggle } from "@/features/theme/ThemeToggle";
import { runningHistoryHref } from "@/features/running/ui/running-paths";
import { ReleaseNotesDialog } from "@/features/release-notes";
import { NotificationsBell } from "@/features/notifications/ui/notifications-bell";
import { useLogout } from "@/features/auth/model/useLogout";
import { useIsAdmin, useSession } from "@/features/auth/lib/auth-client";
import { CoachAvatar } from "@/features/ai-coach/ui/coach-avatar";
import { Link } from "@/components/ui/link";

export const Header = () => {
  const session = useSession();
  const isAdmin = useIsAdmin();
  // The session is only known in the browser: render the login/logout items after mount so server and client HTML match
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const logout = useLogout();
  const t = useI18n();
  const locale = useCurrentLocale();

  // Get user initials for avatar (after mount too: the server never has them)
  const userAvatar = (mounted && session.data?.user?.email?.substring(0, 2).toUpperCase()) || "";


  const handleSignOut = () => {
    logout.mutate();
  };

  const handleCloseDropdown = () => {
    const element = document.activeElement as HTMLElement;
    if (!element) return;
    element.blur();
  };

  return (
    <>
      <div className="navbar bg-base-100 dark:bg-black dark:text-gray-200 px-2 sm:px-4 rounded-tl-lg rounded-tr-lg lg:sticky lg:top-0 lg:z-40 lg:rounded-none lg:border-b lg:border-slate-200 lg:px-6 lg:dark:border-slate-800">
        {/* Logo and Title */}
        <div className="navbar-start w-auto flex-1 min-w-0">
          {/* Home. On a phone only the logo and the name: the icons on the right need the room (nothing may overlap) */}
          <Link
            aria-label="SahaFit"
            className="group flex min-w-0 items-center gap-2 rounded-2xl px-1 py-1 !no-underline transition-colors hover:bg-amber-400/10 sm:gap-3 sm:px-2 lg:hidden"
            href="/"
          >
            <Image
              alt=""
              className="h-10 w-10 flex-none rounded-xl shadow-sm ring-1 ring-amber-400/40 transition-transform duration-200 group-hover:scale-105 sm:h-11 sm:w-11"
              height={44}
              priority
              src={Logo}
              width={44}
            />
            <span className="flex min-w-0 flex-col leading-none">
              <span className="truncate bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300 bg-clip-text text-xl font-black tracking-tight text-transparent">
                SahaFit
              </span>
              <span className="mt-1 hidden truncate text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 sm:block dark:text-amber-100/60">
                Premium Fitness
              </span>
            </span>
          </Link>
        </div>

        {/* User Menu */}
        <div className="navbar-end w-auto flex-none">
          {/* Every account has the bell (its notifications, the team's announcements, the release notes; coaches and
              admins also their students' alerts). Visitors keep the release notes; the room is kept while the session
              is read, so the icons do not move */}
          {mounted && session.data?.user ? (
            <NotificationsBell
              key={session.data.user.id}
              staff={isAdmin || (session.data.user as { accountType?: string }).accountType === "coach"}
              userId={session.data.user.id}
            />
          ) : !mounted || session.isPending ? (
            <span aria-hidden className="inline-block h-10 w-10 flex-none" />
          ) : (
            <ReleaseNotesDialog />
          )}
          <ThemeToggle />
          <LanguageSelector />

          {/* AI coach: from a tablet up only (at 360 px the icons would crush the logo); on a phone it tops the profile menu */}
          <div className="tooltip tooltip-bottom hidden sm:block" data-tip={t("ai_coach.title")}>
            <Link
              aria-label={t("ai_coach.title")}
              className="flex h-12 w-12 items-center justify-center rounded-full text-amber-500 !no-underline transition-colors hover:bg-slate-200 dark:text-amber-400 dark:hover:bg-gray-800"
              href={`/${locale}/ai-coach`}
            >
              <CoachAvatar className="h-9 w-9 transition-transform hover:scale-110" size={36} />
            </Link>
          </div>

          {/* Share moved from the bottom bar (which now holds the running tab); on a phone it is in the profile menu */}
          <div className="tooltip tooltip-bottom hidden sm:block" data-tip={t("bottom_navigation_share.tooltip")}>
            <Link
              aria-label={t("bottom_navigation_share.label")}
              className="flex h-12 w-12 items-center justify-center rounded-full text-amber-500 !no-underline transition-colors hover:bg-slate-200 dark:text-amber-400 dark:hover:bg-gray-800"
              href={`/${locale}/share`}
            >
              <Share2 className="h-5 w-5" />
            </Link>
          </div>

          <div className="dropdown dropdown-end ml-1">
            <div className="tooltip tooltip-bottom" data-tip={t("commons.profile")}>
              <div className="btn btn-ghost btn-circle avatar relative" role="button" tabIndex={0}>
                <div className="w-8 rounded-full bg-primary text-primary-content !flex items-center justify-center text-sm font-medium">
                  {userAvatar || <User className="w-4 h-4" />}
                </div>
              </div>
            </div>

            <ul
              className="mt-3 z-[1] p-2 shadow menu menu-sm dropdown-content bg-base-100 dark:bg-black dark:text-gray-200 rounded-box w-52 border border-slate-200 dark:border-gray-800"
              onClick={handleCloseDropdown}
              tabIndex={0}
            >
              {mounted && isAdmin && (
                <li>
                  <Link className="!no-underline font-semibold text-amber-600 dark:text-amber-400" href="/admin/dashboard" size="base" variant="nav">
                    <ShieldCheck className="w-4 h-4" />
                    Administration
                  </Link>
                </li>
              )}
              <li>
                <Link className="!no-underline font-semibold" href={`/${locale}/ai-coach`} size="base" variant="nav">
                  <CoachAvatar className="h-5 w-5" size={20} />
                  {t("ai_coach.title")}
                </Link>
              </li>
              <li>
                <Link className="!no-underline font-semibold text-amber-700 dark:text-amber-300" href={`/${locale}/abonnement`} size="base" variant="nav">
                  <Crown className="w-4 h-4" />
                  {t("billing.current.title")}
                </Link>
              </li>
              <li>
                <Link className="!no-underline" href="/profile" size="base" variant="nav">
                  <User className="w-4 h-4 text-gray-700 dark:text-gray-300" />
                  {t("commons.profile")}
                </Link>
              </li>
              <li>
                <Link className="!no-underline" href={runningHistoryHref(locale)} size="base" variant="nav">
                  <Footprints className="w-4 h-4 text-gray-700 dark:text-gray-300" />
                  {t("running.nav.my_runs")}
                </Link>
              </li>
              <li>
                <Link className="!no-underline" href="/statistics" size="base" variant="nav">
                  <Activity className="w-4 h-4 text-gray-700 dark:text-gray-300" />
                  {t("bottom_navigation.statistics")}
                </Link>
              </li>
              <li>
                <Link className="!no-underline" href={`/${locale}/share`} size="base" variant="nav">
                  <Share2 className="w-4 h-4 text-gray-700 dark:text-gray-300" />
                  {t("bottom_navigation_share.label")}
                </Link>
              </li>

              <hr className="my-1 border-slate-200 dark:border-gray-800" />

              {!mounted || session.isPending ? null : !session.data ? (
                <>
                  <li>
                    <Link className="!no-underline" href="/auth/signin" size="base" variant="nav">
                      <LogIn className="w-4 h-4 text-gray-700 dark:text-gray-300" />
                      {t("commons.login")}
                    </Link>
                  </li>
                  <li>
                    <Link className="!no-underline" href="/auth/signup" size="base" variant="nav">
                      <UserPlus className="w-4 h-4 text-gray-700 dark:text-gray-300" />
                      {t("commons.register")}
                    </Link>
                  </li>
                </>
              ) : (
                <li>
                  <button
                    className="flex items-center gap-2 text-base text-gray-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-gray-800 rounded-lg px-3 py-2 transition-colors"
                    onClick={handleSignOut}
                  >
                    <LogOut className="w-4 h-4" />
                    {t("commons.logout")}
                  </button>
                </li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
};
