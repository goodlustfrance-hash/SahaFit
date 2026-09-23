"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Angry, Check, Frown, Laugh, LoaderCircle, Meh, Smile } from "lucide-react";
import { useI18n } from "locales/client";

import { RUN_SYNC_LIMITS } from "../../sync/run-sync.schema";

import type { FormEvent } from "react";

import { cn } from "@/shared/lib/utils";

export interface RunMetaValues {
  title: string | null;
  note: string | null;
  feeling: number | null;
}

interface RunMetaFormProps {
  initial: RunMetaValues;
  onSave(values: RunMetaValues): Promise<void>;
  /** Focus the title field once (page shown right after the finish). */
  autoFocusTitle?: boolean;
}

const FEELINGS = [
  { value: 1, icon: Angry },
  { value: 2, icon: Frown },
  { value: 3, icon: Meh },
  { value: 4, icon: Smile },
  { value: 5, icon: Laugh },
] as const;

const clean = (text: string) => {
  const trimmed = text.trim();
  return trimmed.length > 0 ? trimmed : null;
};

/** Title, note and feeling. The text typed is never lost: a failed save keeps it in the fields. */
export function RunMetaForm({ initial, onSave, autoFocusTitle = false }: RunMetaFormProps) {
  const t = useI18n();
  const id = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(initial.title ?? "");
  const [note, setNote] = useState(initial.note ?? "");
  const [feeling, setFeeling] = useState<number | null>(initial.feeling);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  // What is stored: the initial values, then the last values saved from this form
  const [baseline, setBaseline] = useState<RunMetaValues>(initial);

  useEffect(() => {
    if (autoFocusTitle) titleRef.current?.focus({ preventScroll: false });
  }, [autoFocusTitle]);

  const dirty = clean(title) !== (baseline.title ?? null) || clean(note) !== (baseline.note ?? null) || feeling !== baseline.feeling;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (state === "saving") return;
    setState("saving");
    const values: RunMetaValues = { title: clean(title), note: clean(note), feeling };
    try {
      await onSave(values);
      setBaseline(values);
      setState("saved");
    } catch {
      setState("error");
    }
  };

  const change = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    if (state !== "saving") setState("idle");
  };

  return (
    <form className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60" onSubmit={submit}>
      <h2 className="mb-3 text-lg font-bold text-slate-900 dark:text-white">{t("running_history.meta.title")}</h2>

      <label className="mb-1 block text-sm font-semibold text-slate-700 dark:text-slate-200" htmlFor={`${id}-title`}>
        {t("running_history.meta.title_label")}
      </label>
      <input
        className="mb-3 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
        id={`${id}-title`}
        maxLength={RUN_SYNC_LIMITS.maxTitleLength}
        onChange={(event) => change(setTitle)(event.target.value)}
        placeholder={t("running_history.meta.title_placeholder")}
        ref={titleRef}
        type="text"
        value={title}
      />

      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200" htmlFor={`${id}-note`}>
          {t("running_history.meta.note_label")}
        </label>
        <span className="text-xs tabular-nums text-slate-400" dir="ltr">
          {t("running_history.meta.chars", { count: note.length, max: RUN_SYNC_LIMITS.maxNoteLength })}
        </span>
      </div>
      <textarea
        className="mb-3 min-h-24 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
        id={`${id}-note`}
        maxLength={RUN_SYNC_LIMITS.maxNoteLength}
        onChange={(event) => change(setNote)(event.target.value)}
        placeholder={t("running_history.meta.note_placeholder")}
        rows={3}
        value={note}
      />

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">{t("running_history.meta.feeling_label")}</legend>
        <div className="grid grid-cols-5 gap-2">
          {FEELINGS.map(({ value, icon: Icon }) => {
            const selected = feeling === value;
            const label = t(`running_history.meta.feeling_${value}`);
            return (
              <button
                aria-label={selected ? `${label} (${t("running_history.meta.feeling_clear")})` : label}
                aria-pressed={selected}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1.5 text-[11px] font-semibold leading-tight transition",
                  selected
                    ? "border-amber-500 bg-amber-500 text-amber-950 shadow-md shadow-amber-500/20"
                    : "border-slate-300 text-slate-600 hover:border-amber-400 dark:border-slate-600 dark:text-slate-300",
                )}
                key={value}
                onClick={() => change(setFeeling)(selected ? null : value)}
                type="button"
              >
                <Icon aria-hidden className="h-5 w-5" />
                <span className="line-clamp-2 text-center">{label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] px-5 font-bold text-amber-950 shadow-md shadow-amber-500/20 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!dirty || state === "saving"}
          type="submit"
        >
          {state === "saving" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : null}
          {state === "saving" ? t("running_history.meta.saving") : t("running_history.meta.save")}
        </button>
        <span aria-live="polite" className="text-sm">
          {state === "saved" && !dirty ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
              <Check aria-hidden className="h-4 w-4" />
              {t("running_history.meta.saved")}
            </span>
          ) : null}
          {state === "error" ? <span className="text-red-600 dark:text-red-400">{t("running_history.meta.error")}</span> : null}
        </span>
      </div>
    </form>
  );
}
