"use client";

import { useAction } from "next-safe-action/hooks";
import { useCurrentLocale, languages, useI18n } from "locales/client";

import { LanguageCode } from "./language-code";

import { LOCALE_CHOICE_COOKIE } from "@/shared/constants/locale-preference";
import { updateUserAction } from "@/entities/user/model/update-user.action";


export function LanguageSelector() {
  const action = useAction(updateUserAction);
  const currentLocale = useCurrentLocale();

  const t = useI18n();

  const handleLanguageChange = async (newLocale: string) => {
    if (newLocale === currentLocale) return;
    const year = 60 * 60 * 24 * 365;
    // Our cookie records the choice (without it the website is in French, a store app in the phone's language);
    // next-international's renders the next page
    document.cookie = `${LOCALE_CHOICE_COOKIE}=${newLocale}; max-age=${year}; path=/; samesite=lax`;
    document.cookie = `Next-Locale=${newLocale}; max-age=${year}; path=/; samesite=lax`;

    // Save the choice on the account; anonymous visitors simply get an error that we ignore. Never wait more than 1.5 s.
    await Promise.race([action.executeAsync({ locale: newLocale }).catch(() => null), new Promise((resolve) => setTimeout(resolve, 1500))]);

    // A full load is required: the writing direction (right to left for Arabic) is set on the <html> element
    window.location.reload();
  };

  const getLanguageName = (language: string) => {
    switch (language) {
      case "en":
        return "English";
      case "fr":
        return "Français";
      case "es":
        return "Español";
      case "zh-CN":
        return "中文";
      case "ru":
        return "Русский";
      case "pt":
        return "Português";
      case "ar":
        return "العربية";
      default:
        return language;
    }
  };

  return (
    <div className="dropdown dropdown-end">
      <div className="tooltip tooltip-bottom" data-tip={t("commons.change_language")}>
        <div
          className="btn btn-ghost h-8 min-h-8 px-1 flex items-center justify-center hover:bg-slate-200 border-none dark:hover:bg-gray-800 rounded-lg"
          role="button"
          tabIndex={0}
        >
          <LanguageCode locale={currentLocale} />
        </div>
      </div>
      <ul
        className="mt-3 z-[1] p-2 shadow menu menu-sm dropdown-content bg-base-100 dark:bg-black dark:text-gray-200 rounded-box  border border-slate-200 dark:border-gray-800"
        tabIndex={0}
      >
        {languages.map((language) => (
          <li className="" key={language}>
            <button
              className={`flex items-center gap-3 text-base hover:bg-slate-200 dark:hover:bg-gray-800 rounded-lg px-3 py-2 transition-colors whitespace-nowrap min-w-fit ${language === currentLocale ? "font-bold text-amber-600 dark:text-amber-400" : ""}`}
              onClick={() => handleLanguageChange(language)}
            >
              <LanguageCode locale={language} />
              <span className="text-base whitespace-nowrap">{getLanguageName(language)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
