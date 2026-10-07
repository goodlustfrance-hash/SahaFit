"use client";

import { useI18n } from "locales/client";

import { withoutWrittenButtons } from "../model/written-buttons";
import { RichText } from "./rich-text";
import { ModuleCard } from "./module-card";
import { CoachAvatar } from "./coach-avatar";

import type { ChatEntry } from "./chat-stream";

import { cn } from "@/shared/lib/utils";
import { AiReportButton } from "@/features/ai-report/ui/ai-report-button";

/** Messages slide in softly; nothing moves when the system asks for reduced motion. */
const appear = "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-300";

/** Three bouncing dots while the coach has not written anything yet. */
function TypingDots({ label }: { label: string }) {
  return (
    <span className="flex h-6 items-center gap-1">
      <span className="sr-only">{label}</span>
      {[0, 160, 320].map((delay) => (
        <span
          aria-hidden
          className="h-2 w-2 rounded-full bg-amber-500 motion-safe:animate-bounce dark:bg-amber-400"
          key={delay}
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}

/**
 * A message of the chat: the member's on the end side, the coach's on the start side with its avatar, module buttons and
 * a discreet "Report" once its text is complete (Google Play policy on AI-generated content).
 */
export function ChatMessage({ entry }: { entry: ChatEntry }) {
  const t = useI18n();

  if (entry.role === "user") {
    return (
      <div className={cn("flex min-w-0 flex-col items-end ps-8", appear)}>
        <span className="sr-only">{t("ai_coach.you")}</span>
        <div
          className="min-w-0 max-w-[92%] whitespace-pre-wrap break-words rounded-3xl rounded-ee-md bg-gradient-to-br from-amber-400 to-amber-500 px-4 py-2.5 text-[15px] leading-relaxed text-amber-950 shadow-sm [overflow-wrap:anywhere] rtl:bg-gradient-to-bl"
          dir="auto"
        >
          {entry.content}
        </div>
        {entry.status === "failed" && <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">{t("ai_coach.not_sent")}</p>}
      </div>
    );
  }

  // Without a button the model wrote as text (the server turns it into a real button)
  const visible = withoutWrittenButtons(entry.content);
  const waiting = (entry.status === "waiting" || entry.status === "streaming") && !visible;
  const reportable = Boolean(visible) && entry.status !== "waiting" && entry.status !== "streaming";
  return (
    <div className={cn("flex min-w-0 items-start gap-2 pe-4", appear)}>
      <CoachAvatar className="mt-0.5" />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <span className="sr-only">{t("ai_coach.coach")}</span>
        {(waiting || visible) && (
          <div
            className="min-w-0 max-w-full rounded-3xl rounded-ss-md bg-slate-100 px-4 py-2.5 text-[15px] leading-relaxed text-slate-800 shadow-sm dark:bg-white/10 dark:text-slate-100"
            dir="auto"
          >
            {waiting ? <TypingDots label={t("ai_coach.typing")} /> : <RichText streaming={entry.status === "streaming"} text={visible} />}
          </div>
        )}
        {entry.modules.length > 0 && (
          <div className="grid w-full max-w-sm grid-cols-1 gap-2">
            {entry.modules.map((link) => (
              <ModuleCard key={link.module} link={link} />
            ))}
          </div>
        )}
        {entry.status === "stopped" && <p className="text-xs italic text-slate-500 dark:text-slate-400">{t("ai_coach.stopped")}</p>}
        {reportable && (
          <AiReportButton
            className="-mt-1"
            excerpt={visible}
            label={t("ai_coach.report.label")}
            messageId={entry.savedId}
            namespace="ai_coach"
            reportKey={`coach:${entry.savedId ?? entry.id}`}
            source="coach"
          />
        )}
      </div>
    </div>
  );
}
