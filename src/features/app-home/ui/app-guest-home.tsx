import { Calculator, ChevronRight, Dumbbell, PersonStanding, Swords, Target, Zap } from "lucide-react";

import { APP_LEGAL_PATHS, GUEST_HOME_CARDS, GUEST_HOME_LEGAL_PATHS, type GuestHomeCardKey } from "../model/guest-home";
import { appHomeTexts } from "../i18n/app-home-texts";

import type { LucideIcon } from "lucide-react";

import { cn } from "@/shared/lib/utils";
import { paths } from "@/shared/constants/paths";
import { SiteConfig } from "@/shared/config/site-config";
import { Link } from "@/components/ui/link";

const CARD_STYLE: Record<GuestHomeCardKey, { icon: LucideIcon; gradient: string }> = {
  builder: { icon: Dumbbell, gradient: "from-amber-500 to-orange-600" },
  hiit: { icon: Zap, gradient: "from-orange-500 to-rose-600" },
  bag_rounds: { icon: Target, gradient: "from-red-500 to-rose-700" },
  pilates: { icon: PersonStanding, gradient: "from-teal-500 to-emerald-700" },
  combat: { icon: Swords, gradient: "from-red-600 to-slate-800" },
  tools: { icon: Calculator, gradient: "from-violet-500 to-purple-800" },
};

const button =
  "flex min-h-14 w-full items-center justify-center rounded-2xl px-6 text-center text-lg font-black !no-underline transition active:scale-[0.98]";

/**
 * The store apps' home for a visitor without an account (guestHomeFor), instead of the website's presentation page: the
 * name, what works at once without an account as large cards, then the two ways to an account and the legal pages (the
 * apps have no footer). Rendered on the server; nothing here names a platform, a store, a price or the website, so
 * both apps can read it (CLAUDE.md, "iPhone App Rules" and "Galaxy Store Rules").
 */
export function AppGuestHome({ locale }: { locale: string }) {
  const texts = appHomeTexts(locale);

  return (
    <div className="flex flex-1 flex-col px-4 pb-8 pt-6 sm:px-6">
      <header className="text-center">
        <h1 className="text-4xl font-black tracking-tight text-slate-900 dark:text-white">
          Saha<span className="text-amber-500">Fit</span>
        </h1>
        <p className="mt-2 text-base text-slate-600 dark:text-slate-300">{texts.tagline}</p>
      </header>

      <section aria-labelledby="app-home-open" className="mt-7">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400" id="app-home-open">
          {texts.open_title}
        </h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {GUEST_HOME_CARDS.map(({ key, path }) => {
            const { icon: Icon, gradient } = CARD_STYLE[key];
            return (
              <li key={key}>
                <Link
                  className="flex h-full min-h-20 items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-slate-900 !no-underline transition hover:border-amber-400 active:scale-[0.99] dark:border-slate-700 dark:bg-slate-800/60 dark:text-white dark:hover:border-amber-400"
                  href={`/${locale}${path}`}
                >
                  <span
                    className={cn("flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-gradient-to-br text-white", gradient)}
                  >
                    <Icon aria-hidden className="h-6 w-6" />
                  </span>
                  <span className="min-w-0 flex-1 text-start">
                    <span className="block text-lg font-bold leading-tight">{texts.cards[key].title}</span>
                    <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-300">{texts.cards[key].text}</span>
                  </span>
                  <ChevronRight aria-hidden className="h-5 w-5 flex-none text-slate-400 rtl:rotate-180" />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section
        aria-labelledby="app-home-account"
        className="mt-8 rounded-2xl border border-amber-300/60 bg-amber-50 p-5 text-center dark:border-amber-400/30 dark:bg-amber-400/10"
      >
        <h2 className="text-xl font-black text-slate-900 dark:text-white" id="app-home-account">
          {texts.account_title}
        </h2>
        <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{texts.account_text}</p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Link className={cn(button, "bg-amber-500 text-amber-950 hover:bg-amber-400")} href={`/${locale}/${paths.signUp}`}>
            {texts.cta_signup}
          </Link>
          <Link
            className={cn(button, "border-2 border-slate-300 text-slate-900 hover:border-amber-400 dark:border-slate-500 dark:text-white")}
            href={`/${locale}/${paths.signIn}`}
          >
            {texts.cta_signin}
          </Link>
        </div>
      </section>

      <nav aria-label={texts.legal_title} className="mt-8 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
        <Link
          className="text-slate-500 underline-offset-4 hover:underline dark:text-slate-400"
          href={`/${locale}${GUEST_HOME_LEGAL_PATHS.terms}`}
        >
          {texts.terms}
        </Link>
        <Link
          className="text-slate-500 underline-offset-4 hover:underline dark:text-slate-400"
          href={`/${locale}${GUEST_HOME_LEGAL_PATHS.privacy}`}
        >
          {texts.privacy}
        </Link>
        <Link className="text-slate-500 underline-offset-4 hover:underline dark:text-slate-400" href={`/${locale}${APP_LEGAL_PATHS.about}`}>
          {texts.about}
        </Link>
        <a className="text-slate-500 underline-offset-4 hover:underline dark:text-slate-400" href={`mailto:${SiteConfig.email.contact}`}>
          {texts.contact}
        </a>
      </nav>
    </div>
  );
}
