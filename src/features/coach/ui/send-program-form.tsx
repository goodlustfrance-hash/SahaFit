"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { sendProgramToClientAction } from "../model/send-program.action";

import { objectionableCodeOf, objectionableMessage, type ObjectionableCode } from "@/features/coach/model/objectionable-text-messages";
import { PremiumLockCard } from "@/features/billing/ui/premium-lock";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface SendProgramFormProps {
  programId: string;
  programSlug: string;
}

type Result =
  | { status: "idle" | "sending" | "error" }
  | { status: "enrolled"; name: string; url: string }
  | { status: "pending"; name: string }
  | { status: "invited"; email: string }
  | { status: "no_account"; url: string }
  | { status: "locked"; reason: "coach_plan" | "coach_full"; max: number }
  | { status: "refused"; code: ObjectionableCode };

/** Card on the program detail page letting a coach send that program to a client by e-mail. */
export function SendProgramForm({ programId, programSlug }: SendProgramFormProps) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<Result>({ status: "idle" });

  const previewUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/fr/programs/${programSlug}`;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) return;

    setResult({ status: "sending" });
    const response = await sendProgramToClientAction({ programId, email: trimmedEmail }).catch(() => null);
    const data = response?.data;

    if (!data) {
      // The word filter refused the program's title or the coach's name
      const refusal = objectionableCodeOf(response?.serverError);
      setResult(refusal ? { status: "refused", code: refusal } : { status: "error" });
      return;
    }
    if (data.status === "locked") {
      setResult({ status: "locked", reason: data.reason, max: data.max });
    } else if (data.status === "enrolled") {
      setResult({ status: "enrolled", name: data.name, url: data.url });
    } else if (data.status === "pending") {
      setResult({ status: "pending", name: data.name });
    } else if (data.status === "invited") {
      setResult({ status: "invited", email: trimmedEmail });
    } else {
      setResult({ status: "no_account", url: data.url });
    }
  };

  const copyLink = (url: string) => {
    navigator.clipboard?.writeText(url).catch(() => {
      // Clipboard access can silently fail (older browser, missing permission); nothing to recover here.
    });
  };

  return (
    <div className="rounded-2xl border border-amber-300/60 bg-amber-50 p-4 dark:border-amber-700/40 dark:bg-amber-900/10">
      <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t("coach_tools.send_title")}</h3>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("coach_tools.send_hint")}</p>
      <p className="mt-1 truncate text-xs text-slate-400">{previewUrl}</p>

      <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={handleSubmit}>
        <Input
          onChange={(event) => setEmail(event.target.value)}
          placeholder={t("coach_tools.client_email")}
          required
          type="email"
          value={email}
        />
        <Button disabled={result.status === "sending"} type="submit">
          {result.status === "sending" ? t("coach_tools.sending") : t("coach_tools.send")}
        </Button>
      </form>

      {result.status === "enrolled" && (
        <p className="mt-2 text-sm text-green-600">{t("coach_tools.sent_enrolled", { name: result.name })}</p>
      )}
      {result.status === "pending" && <p className="mt-2 text-sm text-green-600">{t("coach_tools.sent_pending", { name: result.name })}</p>}
      {result.status === "invited" && (
        <p className="mt-2 text-sm text-green-600">{t("coach_tools.sent_invited", { email: result.email })}</p>
      )}
      {(result.status === "no_account" || result.status === "enrolled") && (
        <div className="mt-2">
          {result.status === "no_account" && <p className="text-sm text-slate-600 dark:text-slate-400">{t("coach_tools.no_account")}</p>}
          <div className="mt-1 flex gap-2">
            <Input className="flex-1" readOnly value={result.url} />
            <Button aria-label="Copy link" onClick={() => copyLink(result.url)} size="icon" type="button" variant="outline">
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
      {result.status === "error" && <p className="mt-2 text-sm text-red-600">{t("coach_tools.send_error")}</p>}
      {result.status === "refused" && (
        <p className="mt-2 text-sm text-red-600" role="alert">
          {objectionableMessage(result.code, locale)}
        </p>
      )}
      {result.status === "locked" && (
        <PremiumLockCard
          className="mt-3"
          feature="coach"
          text={result.reason === "coach_full" ? t("billing.lock.coach_seats.text", { max: result.max }) : undefined}
        />
      )}
    </div>
  );
}
