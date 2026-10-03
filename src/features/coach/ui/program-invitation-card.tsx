"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { UserCheck } from "lucide-react";
import { useI18n } from "locales/client";

import { acceptProgramInvitationAction, declineProgramInvitationAction } from "../model/answer-program-invitation.action";
import { CoachModeration } from "./coach-moderation";

import { Button } from "@/components/ui/button";

export type InvitationAnswer = "accepted" | "declined";

interface ProgramInvitationCardProps {
  invitationId: string;
  coachId: string;
  coachName: string;
  programId: string;
  programTitle: string;
  /** The program's page, to look at it before answering (left out on that page). */
  programHref?: string;
  onAnswered?: (answer: InvitationAnswer) => void;
}

/**
 * A coach's invitation to follow their program, answered by the member: accepting enrolls them and makes the coach
 * their coach (who may then receive their AI coach alerts), declining forgets it. Says so before the member answers.
 * The member can also report the program or block the coach from here (CoachModeration).
 */
export function ProgramInvitationCard({
  invitationId,
  coachId,
  coachName,
  programId,
  programTitle,
  programHref,
  onAnswered,
}: ProgramInvitationCardProps) {
  const t = useI18n();
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "sending" | "error" | "blocked" | InvitationAnswer>("idle");

  const answer = async (choice: InvitationAnswer) => {
    setPhase("sending");
    const action = choice === "accepted" ? acceptProgramInvitationAction : declineProgramInvitationAction;
    const response = await action({ invitationId }).catch(() => null);
    if (!response?.data) {
      setPhase("error");
      return;
    }
    setPhase(choice);
    onAnswered?.(choice);
    router.refresh();
  };

  if (phase === "accepted" || phase === "declined" || phase === "blocked") {
    return (
      <p className="rounded-2xl border border-amber-400/50 bg-amber-50 p-4 text-sm font-medium text-amber-900 dark:bg-amber-500/10 dark:text-amber-100" role="status">
        {phase === "blocked"
          ? t("coach_tools.block_done", { name: coachName })
          : t(phase === "accepted" ? "coach_tools.invitation_accepted" : "coach_tools.invitation_declined")}
      </p>
    );
  }

  return (
    <div className="rounded-2xl border border-amber-400/60 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-500/10">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-2xl bg-amber-400 text-amber-950">
          <UserCheck aria-hidden className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-slate-900 dark:text-white">{t("coach_tools.invitation_text", { name: coachName, title: programTitle })}</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t("coach_tools.invitation_consent", { name: coachName })}</p>
          {programHref && (
            <Link className="mt-2 inline-block text-sm font-semibold text-amber-700 underline-offset-2 hover:underline dark:text-amber-300" href={programHref}>
              {t("coach_tools.invitation_view")}
            </Link>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button className="min-h-10" disabled={phase === "sending"} onClick={() => answer("accepted")} type="button">
          {t("coach_tools.invitation_accept")}
        </Button>
        <Button className="min-h-10" disabled={phase === "sending"} onClick={() => answer("declined")} type="button" variant="outline">
          {t("coach_tools.invitation_decline")}
        </Button>
      </div>
      {phase === "error" && (
        <p className="mt-2 text-sm text-red-600" role="alert">
          {t("coach_tools.invitation_error")}
        </p>
      )}
      <CoachModeration
        className="mt-2 border-t border-amber-400/30 pt-1"
        coachId={coachId}
        coachName={coachName}
        onBlocked={() => {
          setPhase("blocked");
          onAnswered?.("declined");
        }}
        programId={programId}
      />
    </div>
  );
}
