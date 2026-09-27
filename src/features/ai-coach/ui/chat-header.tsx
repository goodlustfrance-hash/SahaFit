"use client";

import { EllipsisVertical, SquarePen, Trash2 } from "lucide-react";
import { rtlLocales } from "locales/types";
import { useCurrentLocale, useI18n } from "locales/client";

import { CoachAvatar } from "./coach-avatar";

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const iconButton =
  "inline-flex h-10 min-w-10 flex-none items-center justify-center gap-2 rounded-full px-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800";

interface ChatHeaderProps {
  remaining: number | null;
  /** The chat is open (consent given): the actions are shown. */
  actions: boolean;
  /** An answer is on its way: a new conversation waits for it. */
  busy: boolean;
  onNewConversation(): void;
  onClearHistory(): void;
}

/** "Coach IA", the messages left today, a new conversation and the menu with the deletion of the history. */
export function ChatHeader({ remaining, actions, busy, onNewConversation, onClearHistory }: ChatHeaderProps) {
  const t = useI18n();
  const locale = useCurrentLocale();

  return (
    <header className="flex min-w-0 items-center gap-3 border-b border-slate-200/80 pb-3 dark:border-slate-700/60">
      <CoachAvatar className="h-11 w-11" size={44} />
      <div className="min-w-0 flex-1">
        <h1 className="flex flex-wrap items-center gap-x-2 text-xl font-black leading-tight text-slate-900 dark:text-white">
          {t("ai_coach.title")}
        </h1>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {remaining === null ? t("ai_coach.tagline") : t("ai_coach.remaining", { count: remaining })}
        </p>
      </div>
      {actions && (
        <div className="flex flex-none items-center gap-1">
          <button
            aria-label={t("ai_coach.new_conversation")}
            className={iconButton}
            disabled={busy}
            onClick={onNewConversation}
            title={t("ai_coach.new_conversation")}
            type="button"
          >
            <SquarePen aria-hidden className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            <span className="hidden md:inline">{t("ai_coach.new_conversation")}</span>
          </button>
          {/* Not modal: the confirmation dialog opened from the menu keeps the page usable once closed */}
          <DropdownMenu dir={rtlLocales.includes(locale) ? "rtl" : "ltr"} modal={false}>
            <DropdownMenuTrigger aria-label={t("ai_coach.more_options")} className={iconButton} title={t("ai_coach.more_options")}>
              <EllipsisVertical aria-hidden className="h-5 w-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="min-w-[14rem] rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-[#1a1a1b]"
            >
              <DropdownMenuItem
                className="flex items-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 hover:text-red-700 focus:bg-red-50 focus:text-red-700 dark:text-red-400 dark:hover:bg-red-500/10 dark:hover:text-red-300 dark:focus:bg-red-500/10"
                onSelect={onClearHistory}
              >
                <Trash2 aria-hidden className="h-4 w-4" />
                {t("ai_coach.clear_history")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </header>
  );
}
