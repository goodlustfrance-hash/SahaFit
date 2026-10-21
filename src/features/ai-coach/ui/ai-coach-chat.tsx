"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { Coins, LoaderCircle, LogIn, RotateCcw } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { AI_MESSAGE_MAX_LENGTH } from "../model/protocol";
import { useAiCoachChat } from "./use-ai-coach-chat";
import { CrisisNumbers } from "./emergency-numbers";
import { ConsentCard } from "./consent-card";
import { CoachAvatar } from "./coach-avatar";
import { ChatMessage } from "./chat-message";
import { ChatHeader } from "./chat-header";
import { ChatComposer } from "./chat-composer";

import type { ReactNode } from "react";
import type { ChatErrorCode } from "./chat-stream";

import { cn } from "@/shared/lib/utils";
import { useWorkoutSessionStore } from "@/features/workout-session/model/workout-session.store";
import { ConfirmDialog } from "@/features/running/ui/summary/confirm-dialog";

const SUGGESTIONS = ["workout", "knee", "meals", "motivation"] as const;
// No answer came (refused, failed): the crisis numbers show with the error, in case that message needed them
const NO_ANSWER: ReadonlySet<ChatErrorCode> = new Set<ChatErrorCode>(["refused", "unavailable", "busy", "network"]);
// Closer than this to the end of the conversation, the member is "at the bottom" and the answer is followed
const STICK_DISTANCE = 96;

const isTouchScreen = () => typeof window !== "undefined" && window.matchMedia("(hover: none) and (pointer: coarse)").matches;

function Mascot({ className }: { className?: string }) {
  return (
    <CoachAvatar className={cn("h-24 w-24 drop-shadow-[0_8px_28px_rgba(34,211,238,0.35)] motion-safe:animate-float", className)} size={96} />
  );
}

/** A centred message for the states without a chat (loading, unavailable, signed out…). */
function StateCard({ title, text, children }: { title?: string; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-2 py-10 text-center">
      <Mascot />
      {title && <h2 className="text-xl font-black text-slate-900 dark:text-white">{title}</h2>}
      <p className="max-w-sm text-sm leading-relaxed text-slate-600 dark:text-slate-300">{text}</p>
      {children}
    </div>
  );
}

const secondaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 !no-underline transition hover:border-amber-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:border-white/15 dark:bg-white/5 dark:text-slate-100";

/**
 * The member's chat with the SahaFit AI coach: consent first, then the conversation with streamed answers, module
 * buttons, suggestions when empty, and a composer that stays above the bottom navigation. The page scrolls (not a
 * box inside it), so the mobile browser bars and keyboard behave as everywhere else in the app. `country` comes from the
 * request (never stored): its emergency numbers come first.
 */
export function AiCoachChat({ country }: { country: string | null }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const chat = useAiCoachChat();
  const workoutBar = useWorkoutSessionStore((state) => state.isWorkoutActive);
  const [draft, setDraft] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const composerRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  // Follow the answer while it is written, unless the member scrolled up to read
  const stickRef = useRef(true);

  /** How far the end of the conversation is below the top of the composer (negative: already in view). */
  const distanceToEnd = () => {
    const end = endRef.current;
    const composer = composerRef.current;
    if (!end || !composer) return 0;
    return end.getBoundingClientRect().bottom - composer.getBoundingClientRect().top;
  };

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (distanceToEnd() <= STICK_DISTANCE) stickRef.current = true;
      else if (y < lastY) stickRef.current = false;
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // New text, a new message or an error: keep the end in view (instantly, so it never fights the member's own scroll)
  useLayoutEffect(() => {
    if (!stickRef.current) return;
    const distance = distanceToEnd();
    if (distance > 0) window.scrollBy({ top: distance + 8, behavior: "instant" });
  }, [chat.messages, chat.failure, chat.phase]);

  const submit = async (text: string, { fromComposer }: { fromComposer: boolean }) => {
    if (!text.trim() || chat.busy) return;
    stickRef.current = true;
    if (fromComposer) setDraft("");
    // Back to the field for the next message (a tapped suggestion does not open the phone keyboard)
    if (fromComposer || !isTouchScreen()) textareaRef.current?.focus();
    const code = await chat.send(text);
    // Too long or refused: the text comes back to be shortened or rephrased (unless something new was typed meanwhile)
    if (code === "too_long" || code === "refused") setDraft((current) => (current.trim() ? current : text.trim()));
  };

  const errorText = (code: ChatErrorCode): string => {
    switch (code) {
      case "quota":
        // Free account: messages offered once, nothing to wait for; Premium: tomorrow's messages
        if (chat.allowancePeriod === "once") return t("ai_coach.errors.quota_free", { limit: chat.dailyLimit ?? 0 });
        return chat.dailyLimit ? t("ai_coach.errors.quota", { limit: chat.dailyLimit }) : t("ai_coach.errors.quota_generic");
      case "too_long":
        return t("ai_coach.errors.too_long", { max: AI_MESSAGE_MAX_LENGTH });
      default:
        return t(`ai_coach.errors.${code}`);
    }
  };

  if (chat.phase === "loading") {
    return (
      <div aria-busy="true" className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-slate-500 dark:text-slate-400" role="status">
        <LoaderCircle aria-hidden className="h-8 w-8 animate-spin text-amber-500 motion-reduce:animate-none" />
        <p className="text-sm font-medium">{t("ai_coach.loading")}</p>
      </div>
    );
  }

  const header = (
    <ChatHeader
      actions={chat.phase === "ready"}
      busy={chat.busy}
      onClearHistory={() => setConfirmClear(true)}
      onNewConversation={() => {
        chat.newConversation();
        setDraft("");
        textareaRef.current?.focus();
      }}
      remaining={chat.phase === "ready" ? chat.remaining : null}
    />
  );

  if (chat.phase !== "ready" && chat.phase !== "consent") {
    return (
      <div className="flex min-w-0 flex-1 flex-col">
        {header}
        {chat.phase === "not_configured" && <StateCard text={t("ai_coach.unavailable_text")} title={t("ai_coach.unavailable_title")} />}
        {chat.phase === "load_failed" && (
          <StateCard text={t("ai_coach.load_failed")}>
            <button className={secondaryButton} onClick={() => void chat.load()} type="button">
              <RotateCcw aria-hidden className="h-4 w-4" />
              {t("ai_coach.retry")}
            </button>
          </StateCard>
        )}
        {chat.phase === "signed_out" && (
          <StateCard text={t("ai_coach.signed_out")}>
            <Link className={secondaryButton} href={`/${locale}/auth/signin`}>
              <LogIn aria-hidden className="h-4 w-4" />
              {t("ai_coach.sign_in")}
            </Link>
          </StateCard>
        )}
      </div>
    );
  }

  if (chat.phase === "consent") {
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-4 pb-6">
        {header}
        <ConsentCard failed={chat.consentFailed} onAccept={() => void chat.acceptConsent()} pending={chat.consentPending} />
      </div>
    );
  }

  const quotaReached = chat.remaining === 0;
  const failure = chat.failure;
  const softFailure = failure?.code === "quota" || failure?.code === "too_many";
  const empty = chat.messages.length === 0;

  return (
    // At least a screen tall (less the bottom navigation): a short conversation still has its composer at the bottom
    <div className="flex min-h-[calc(100dvh-4.5rem-env(safe-area-inset-bottom))] min-w-0 flex-1 flex-col">
      {header}

      <div
        aria-busy={chat.busy}
        aria-label={t("ai_coach.title")}
        aria-live="polite"
        className={cn("flex min-w-0 flex-col gap-4 pt-4", empty ? "pb-0" : "flex-1 pb-2")}
        role="log"
      >
        {chat.messages.map((entry) => (
          <ChatMessage entry={entry} key={entry.id} />
        ))}
      </div>

      {empty && (
        <section
          aria-labelledby="ai-coach-empty-title"
          className="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center motion-safe:animate-in motion-safe:fade-in-0"
        >
          <Mascot />
          <h2 className="text-xl font-black text-slate-900 dark:text-white" id="ai-coach-empty-title">
            {t("ai_coach.empty.title")}
          </h2>
          <p className="max-w-sm text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t("ai_coach.empty.text")}</p>
          <ul aria-label={t("ai_coach.suggestions_label")} className="mt-2 grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
            {SUGGESTIONS.map((key) => {
              const text = t(`ai_coach.suggestions.${key}`);
              return (
                <li className="min-w-0" key={key}>
                  <button
                    className="flex min-h-12 w-full min-w-0 items-center rounded-2xl border border-amber-300/70 bg-amber-50/70 px-4 py-2 text-start text-sm font-semibold text-amber-950 transition hover:border-amber-400 hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-100 dark:hover:bg-amber-500/20"
                    disabled={chat.busy || quotaReached}
                    onClick={() => void submit(text, { fromComposer: false })}
                    type="button"
                  >
                    <span className="min-w-0 break-words">{text}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {failure && (
        <div
          className={cn(
            "mb-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border px-4 py-3 text-sm motion-safe:animate-in motion-safe:fade-in-0",
            softFailure
              ? "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200",
          )}
          role="alert"
        >
          <p className="min-w-0 flex-1 basis-48 break-words font-medium leading-snug">{errorText(failure.code)}</p>
          {NO_ANSWER.has(failure.code) && <CrisisNumbers country={country} />}
          {failure.retryText && (
            <button className={cn(secondaryButton, "min-h-10 flex-none")} disabled={chat.busy} onClick={chat.retry} type="button">
              <RotateCcw aria-hidden className="h-4 w-4" />
              {t("ai_coach.retry")}
            </button>
          )}
          {failure.code === "unauthorized" && (
            <Link className={cn(secondaryButton, "min-h-10 flex-none")} href={`/${locale}/auth/signin`}>
              <LogIn aria-hidden className="h-4 w-4" />
              {t("ai_coach.sign_in")}
            </Link>
          )}
          {failure.code === "quota" && (
            <Link className={cn(secondaryButton, "min-h-10 flex-none")} href={`/${locale}/profile#credits`}>
              <Coins aria-hidden className="h-4 w-4" />
              {t("ai_coach.add_credits")}
            </Link>
          )}
        </div>
      )}

      {quotaReached && failure?.code !== "quota" && (
        <div className="mb-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100">
          <p className="min-w-0 flex-1 basis-48 break-words font-medium leading-snug">{errorText("quota")}</p>
          <Link className={cn(secondaryButton, "min-h-10 flex-none")} href={`/${locale}/profile#credits`}>
            <Coins aria-hidden className="h-4 w-4" />
            {t("ai_coach.add_credits")}
          </Link>
        </div>
      )}

      <div aria-hidden className="h-px" ref={endRef} />

      <ChatComposer
        busy={chat.busy}
        country={country}
        disabled={quotaReached}
        onChange={setDraft}
        onSend={() => void submit(draft, { fromComposer: true })}
        onStop={chat.stop}
        placeholder={
          quotaReached
            ? chat.allowancePeriod === "once"
              ? t("ai_coach.composer.placeholder_quota_free")
              : t("ai_coach.composer.placeholder_quota")
            : t("ai_coach.composer.placeholder")
        }
        raised={workoutBar}
        rootRef={composerRef}
        textareaRef={textareaRef}
        value={draft}
      />

      <ConfirmDialog
        cancelLabel={t("ai_coach.clear_cancel")}
        confirmLabel={t("ai_coach.clear_confirm")}
        description={t("ai_coach.clear_text")}
        errorText={t("ai_coach.clear_failed")}
        onConfirm={async () => {
          await chat.clearHistory();
          setDraft("");
        }}
        onOpenChange={setConfirmClear}
        open={confirmClear}
        title={t("ai_coach.clear_title")}
      />
    </div>
  );
}
