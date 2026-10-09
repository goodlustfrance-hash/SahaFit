"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { createBlankProgramAction } from "../model/create-blank-program.action";

import { objectionableCodeOf, objectionableMessage, type ObjectionableCode } from "@/features/coach/model/objectionable-text-messages";
import { SimpleSelect } from "@/components/ui/simple-select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const WEEK_OPTIONS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const SESSION_OPTIONS = Array.from({ length: 7 }, (_, i) => String(i + 1));

export function BlankProgramForm() {
  const t = useI18n();
  const locale = useCurrentLocale();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [weeks, setWeeks] = useState("4");
  const [sessionsPerWeek, setSessionsPerWeek] = useState("3");
  const [status, setStatus] = useState<"ready" | "saving" | "error" | "limit" | ObjectionableCode>("ready");
  const refusal = objectionableCodeOf(status);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    setStatus("saving");
    const result = await createBlankProgramAction({
      title: trimmedTitle,
      weeks: Number(weeks),
      sessionsPerWeek: Number(sessionsPerWeek),
    }).catch(() => null);

    if (result?.data) {
      router.push(`/programs/${result.data.slug}/edit`);
      return;
    }
    setStatus(objectionableCodeOf(result?.serverError) ?? (result?.serverError === "TOO_MANY_PROGRAMS" ? "limit" : "error"));
  };

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <Input
        maxLength={60}
        onChange={(e) => {
          setTitle(e.target.value);
          setStatus("ready");
        }}
        placeholder={t("commons.title_placeholder")}
        required
        value={title}
      />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{t("program_editor.blank_weeks")}</span>
          <SimpleSelect onValueChange={setWeeks} options={WEEK_OPTIONS.map((value) => ({ value, label: value }))} value={weeks} />
        </div>
        <div>
          <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">{t("program_editor.blank_sessions")}</span>
          <SimpleSelect
            onValueChange={setSessionsPerWeek}
            options={SESSION_OPTIONS.map((value) => ({ value, label: value }))}
            value={sessionsPerWeek}
          />
        </div>
      </div>
      <Button className="w-full sm:w-auto" disabled={status === "saving" || !title.trim()} type="submit">
        <Sparkles className="mr-2 h-4 w-4" />
        {status === "saving" ? t("program_generator.generating") : t("program_editor.blank_create")}
      </Button>
      {status === "error" && <p className="text-sm font-medium text-red-600 dark:text-red-400">{t("program_generator.error")}</p>}
      {status === "limit" && <p className="text-sm font-medium text-red-600 dark:text-red-400">{t("program_generator.limit")}</p>}
      {refusal && (
        <p className="text-sm font-medium text-red-600 dark:text-red-400" role="alert">
          {objectionableMessage(refusal, locale)}
        </p>
      )}
    </form>
  );
}
