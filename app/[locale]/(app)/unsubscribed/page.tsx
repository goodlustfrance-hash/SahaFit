import Link from "next/link";
import { MailCheck, MailX } from "lucide-react";
import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { preferredLocale } from "@/shared/constants/locale-preference";
import { newsEmailSettingPath, unsubscribedStatus } from "@/features/account/model/news-email";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  // Reached from an e-mail only: nothing for search engines
  return { title: t("account.unsubscribed_page.meta_title"), robots: { index: false, follow: false } };
}

/**
 * Where the unsubscribe link of an announcement e-mail leads (GET /api/announcements/unsubscribe redirects here, in the
 * member's language). Open to everyone: the link works without signing in, so this page needs no account either
 * ("unsubscribed" is not a members-only section, shared/constants/access.ts). It only says what the link did; turning
 * the e-mails back on is the profile's switch, which asks to sign in.
 */
export default async function UnsubscribedPage({ params, searchParams }: PageProps) {
  const [{ locale }, query, t] = await Promise.all([params, searchParams, getI18n()]);
  const ok = unsubscribedStatus(query.status) === "ok";
  const Icon = ok ? MailCheck : MailX;

  return (
    <div className="flex flex-1 items-start justify-center px-4 py-10 sm:py-16">
      <section
        aria-labelledby="unsubscribed-title"
        className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-white/10 dark:bg-white/5 sm:p-8"
      >
        <span
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
            ok ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
          }`}
        >
          <Icon aria-hidden className="h-7 w-7" />
        </span>
        <h1 className="mt-4 text-2xl font-black text-slate-900 dark:text-white" id="unsubscribed-title">
          {ok ? t("account.unsubscribed_page.ok_title") : t("account.unsubscribed_page.invalid_title")}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-slate-700 dark:text-slate-200">
          {ok ? t("account.unsubscribed_page.ok_text") : t("account.unsubscribed_page.invalid_text")}
        </p>
        {ok && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t("account.unsubscribed_page.ok_reenable")}</p>}
        <div className="mt-6 flex flex-col items-stretch gap-2 sm:flex-row sm:justify-center">
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-amber-400 px-5 py-2 text-sm font-bold text-amber-950 !no-underline transition hover:bg-amber-300"
            href={newsEmailSettingPath(locale)}
          >
            {ok ? t("account.unsubscribed_page.ok_button") : t("account.unsubscribed_page.invalid_button")}
          </Link>
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 px-5 py-2 text-sm font-bold text-slate-800 !no-underline transition hover:border-slate-400 dark:border-white/15 dark:text-slate-100"
            href={`/${preferredLocale(locale)}`}
          >
            {t("account.unsubscribed_page.home")}
          </Link>
        </div>
      </section>
    </div>
  );
}
