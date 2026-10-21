"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { ArrowUp, Square } from "lucide-react";
import { useI18n } from "locales/client";

import { AI_MESSAGE_MAX_LENGTH } from "../model/protocol";
import { EmergencyNumbersButton } from "./emergency-numbers";

import type { KeyboardEvent, RefObject } from "react";

import { cn } from "@/shared/lib/utils";

// 5 lines of 24 px plus the vertical padding: beyond that the field scrolls
const MAX_HEIGHT = 5 * 24 + 20;
// The counter shows up near the limit only
const COUNTER_FROM = AI_MESSAGE_MAX_LENGTH - 200;

interface ChatComposerProps {
  value: string;
  onChange(value: string): void;
  onSend(): void;
  onStop(): void;
  /** An answer is on its way: the send button becomes Stop. */
  busy: boolean;
  /** Nothing can be sent (messages of the day used up). */
  disabled: boolean;
  placeholder: string;
  /** The workout bar is docked above the bottom navigation: stay above it too. */
  raised: boolean;
  rootRef: RefObject<HTMLFormElement | null>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  /** The member's country (from the request), whose emergency numbers come first in the list. */
  country: string | null;
}

/**
 * The message field, sticky above the bottom navigation (and the iPhone home indicator) so it stays in view while the
 * conversation scrolls and when the keyboard opens. Enter sends on a computer; on a touch screen Enter is a new line and
 * the button sends. Under it, the reminder that this is an AI, and the emergency numbers one tap away.
 */
export function ChatComposer(props: ChatComposerProps) {
  const { value, onChange, onSend, onStop, busy, disabled, placeholder, raised, rootRef, textareaRef, country } = props;
  const t = useI18n();
  const touchKeyboard = useRef(false);

  useEffect(() => {
    touchKeyboard.current = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  }, []);

  // Grows with the text up to 5 lines
  useLayoutEffect(() => {
    const field = textareaRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, MAX_HEIGHT)}px`;
    field.style.overflowY = field.scrollHeight > MAX_HEIGHT ? "auto" : "hidden";
  }, [value, textareaRef]);

  const canSend = !busy && !disabled && value.trim().length > 0;

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Shift+Enter, an input method composing (Chinese, Japanese…) or a touch keyboard: a new line
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || touchKeyboard.current) return;
    event.preventDefault();
    if (canSend) onSend();
  };

  return (
    <form
      className={cn(
        "sticky z-20 -mx-3 mt-2 border-t border-slate-200/70 bg-white/90 px-3 pb-2 pt-2 backdrop-blur-xl dark:border-slate-700/60 dark:bg-[#232324]/90 sm:-mx-6 sm:px-6",
        // Above the navigation (about 4.4rem tall), which grows by the home indicator inset (iPhone, installed app)
        raised ? "bottom-[calc(7rem+env(safe-area-inset-bottom))] lg:bottom-16" : "bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-0",
      )}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSend();
      }}
      ref={rootRef}
    >
      <div
        className={cn(
          "flex min-w-0 items-end gap-2 rounded-3xl border border-slate-300 bg-white py-1 pe-1 ps-4 shadow-sm transition-colors focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-400/30 dark:border-white/15 dark:bg-[#1a1a1b]",
          disabled && "opacity-60",
        )}
      >
        <textarea
          aria-label={t("ai_coach.composer.label")}
          className="min-w-0 flex-1 resize-none bg-transparent py-2.5 text-base leading-6 text-slate-900 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed dark:text-white dark:placeholder:text-slate-500"
          dir="auto"
          disabled={disabled}
          maxLength={AI_MESSAGE_MAX_LENGTH}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          ref={textareaRef}
          rows={1}
          value={value}
        />
        {busy ? (
          <button
            aria-label={t("ai_coach.composer.stop")}
            className="mb-0.5 flex h-11 w-11 flex-none items-center justify-center rounded-full bg-slate-900 text-white transition hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 active:scale-95 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            onClick={onStop}
            title={t("ai_coach.composer.stop")}
            type="button"
          >
            <Square aria-hidden className="h-4 w-4 fill-current" />
          </button>
        ) : (
          <button
            aria-label={t("ai_coach.composer.send")}
            className="mb-0.5 flex h-11 w-11 flex-none items-center justify-center rounded-full bg-gradient-to-br from-[#f59e0b] to-[#fbbf24] text-amber-950 shadow-md shadow-amber-500/30 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 active:scale-95 disabled:cursor-not-allowed disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-400 disabled:shadow-none dark:disabled:from-white/10 dark:disabled:to-white/10 dark:disabled:text-white/40"
            disabled={!canSend}
            title={t("ai_coach.composer.send")}
            type="submit"
          >
            <ArrowUp aria-hidden className="h-5 w-5" strokeWidth={2.5} />
          </button>
        )}
      </div>
      <div className="mt-1 flex min-w-0 items-start justify-between gap-3 px-1">
        <p className="min-w-0 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
          {t("ai_coach.disclaimer")} <EmergencyNumbersButton country={country} />
        </p>
        {value.length >= COUNTER_FROM && (
          <p
            aria-live="polite"
            className={cn(
              "flex-none text-[11px] font-semibold tabular-nums",
              value.length >= AI_MESSAGE_MAX_LENGTH ? "text-red-600 dark:text-red-400" : "text-slate-500 dark:text-slate-400",
            )}
            dir="ltr"
          >
            {t("ai_coach.composer.counter", { count: value.length, max: AI_MESSAGE_MAX_LENGTH })}
          </p>
        )}
      </div>
    </form>
  );
}
