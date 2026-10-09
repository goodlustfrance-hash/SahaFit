"use client";

import { useEffect, useId, useState } from "react";
import { CalendarClock, ImageOff, Languages, LoaderCircle, Save, Trash2, X } from "lucide-react";

import {
  deleteAnnouncementAction,
  publishAnnouncementAction,
  saveAnnouncementAction,
  translateAnnouncementAction,
  unpublishAnnouncementAction,
} from "../model/announcement-admin.action";
import {
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_KINDS,
  ANNOUNCEMENT_PLACE_MAX,
  ANNOUNCEMENT_TITLE_MAX,
  safeImageUrl,
  TRANSLATED_LOCALES,
} from "../model/announcement";
import { getAnnouncementAudienceAction } from "../actions/announcement-audience.action";
import { AnnouncementPublishPanel } from "./announcement-publish-panel";
import {
  applyTranslations,
  draftFromAnnouncement,
  draftIssues,
  draftMissingTranslations,
  draftToInput,
  emptyDraft,
  frenchSource,
  hasTranslatedText,
  isDraftDirty,
  isMissingFrenchTitle,
  publishBlockers,
} from "./announcement-draft";
import { channelStates, KIND_LABELS, LOCALE_NAMES, plural, STATUS_LABELS } from "./admin-announcement-view";

import type { AnnouncementKind } from "@prisma/client";
import type { DeliveryProgress } from "../server/deliver-announcement.server";
import type { AdminAnnouncement } from "../server/announcements.server";
import type { TranslatedLocale } from "../model/announcement";
import type { AnnouncementAudience } from "../actions/announcement-audience.server";
import type { AnnouncementDraft, AnnouncementLocale, DraftField, DraftIssue } from "./announcement-draft";
import type { Notice } from "./admin-announcement-view";

import { cn } from "@/shared/lib/utils";

type ActionResult = { serverError?: string; validationErrors?: unknown } | undefined;

/** The server's French refusal, else a check of the form (the schema is the same on both sides), else `fallback` */
const failure = (result: ActionResult, fallback: string): Notice => ({
  tone: "error",
  text: result?.serverError ?? (result?.validationErrors ? "Vérifie les champs du formulaire." : fallback),
});

interface AnnouncementEditorProps {
  /** The saved announcement (its latest copy), null for a new one */
  announcement: AdminAnnouncement | null;
  audience: AnnouncementAudience;
  progress: DeliveryProgress | null;
  running: string | null;
  /** The result of the form's buttons, shown next to them */
  notice: Notice | null;
  run: (key: string, task: () => Promise<Notice | void>) => Promise<void>;
  /** Saved, unpublished: the page keeps the copy (and learns the id of a new one) */
  onSaved: (announcement: AdminAnnouncement) => void;
  /** Published: the page follows the sending until it is done and says how it went */
  onPublished: (announcement: AdminAnnouncement, progress: DeliveryProgress | null, wasPublished: boolean) => Promise<Notice>;
  onResume: () => Promise<Notice>;
  onDeleted: (id: string) => void;
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
  /** Says something above the form (the checks before an action) */
  onNotice: (notice: Notice) => void;
}

/** Admin → Annonces: write one announcement in French, translate it, save it, publish it with its sendings. */
export function AnnouncementEditor({
  announcement,
  audience,
  progress,
  running,
  notice,
  run,
  onSaved,
  onPublished,
  onResume,
  onDeleted,
  onClose,
  onDirtyChange,
  onNotice,
}: AnnouncementEditorProps) {
  const [draft, setDraft] = useState<AnnouncementDraft>(() => (announcement ? draftFromAnnouncement(announcement) : emptyDraft()));
  const [saved, setSaved] = useState<AnnouncementDraft | null>(() => (announcement ? draftFromAnnouncement(announcement) : null));
  // The French title is required, but a new form does not start in red: the message waits for a first save
  const [attempted, setAttempted] = useState(false);
  const [tab, setTab] = useState<TranslatedLocale>("en");
  const [translatedFrom, setTranslatedFrom] = useState<string | null>(null);
  const [sendPush, setSendPush] = useState(false);
  const [sendEmail, setSendEmail] = useState(false);
  const [confirmation, setConfirmation] = useState<{ audience: AnnouncementAudience } | null>(null);
  const formId = useId();

  const dirty = isDraftDirty(draft, saved);
  const issues = draftIssues(draft).filter((issue) => attempted || !(issue.locale === "fr" && issue.field === "title" && isMissingFrenchTitle(draft)));
  const missing = draftMissingTranslations(draft);
  const status = announcement?.status ?? null;
  const busy = running !== null;
  const waiting = busy ? "cursor-wait opacity-50" : "";

  useEffect(() => onDirtyChange(dirty), [dirty]);

  // Leaving the page with unsaved changes asks first (the browser's own message)
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Any change to the form makes an open confirmation outdated
  const change = (next: AnnouncementDraft) => {
    setDraft(next);
    setConfirmation(null);
  };
  const setText = (locale: AnnouncementLocale, field: "title" | "body", value: string) =>
    change({ ...draft, texts: { ...draft.texts, [locale]: { ...draft.texts[locale], [field]: value } } });

  const keepSaved = (result: AdminAnnouncement) => {
    const next = draftFromAnnouncement(result);
    setDraft(next);
    setSaved(next);
  };

  /** Saves the form; returns the saved announcement, or the reason it was not */
  const saveNow = async (): Promise<AdminAnnouncement | Notice> => {
    const result = await saveAnnouncementAction(draftToInput(draft));
    if (!result?.data) return failure(result, "L'annonce n'a pas été enregistrée.");
    keepSaved(result.data.announcement);
    return result.data.announcement;
  };
  const isNotice = (value: AdminAnnouncement | Notice): value is Notice => "tone" in value;

  const save = () => {
    setAttempted(true);
    if (draftIssues(draft).length > 0) {
      onNotice({ tone: "error", text: "Corrige les champs en rouge avant d'enregistrer." });
      return;
    }
    void run("save", async () => {
      const result = await saveNow();
      if (isNotice(result)) return result;
      onSaved(result);
      return {
        tone: "ok",
        text:
          result.status === "published"
            ? "Modifications enregistrées : la cloche montre déjà le nouveau texte. Rien n'est renvoyé."
            : result.status === "unpublished"
              ? "Enregistrée. Elle reste hors de la cloche tant que tu ne la publies pas à nouveau."
              : "Brouillon enregistré. Les membres ne le voient pas encore.",
      };
    });
  };

  const translate = () => {
    const fr = draft.texts.fr;
    if (!fr.title.trim() || !fr.body.trim()) {
      onNotice({ tone: "error", text: "Écris d'abord le titre et le texte en français : la traduction part de là." });
      return;
    }
    if (hasTranslatedText(draft) && !window.confirm("Remplacer les traductions déjà écrites par celles de l'IA ?")) return;
    const source = frenchSource(draft);
    void run("translate", async () => {
      const result = await translateAnnouncementAction({ title: fr.title, body: fr.body });
      if (!result?.data) return failure(result, "La traduction n'a pas abouti. Réessaie dans un instant.");
      const { translations } = result.data;
      const { filled, missing: left } = applyTranslations(draft, translations);
      setDraft((current) => applyTranslations(current, translations).draft);
      setConfirmation(null);
      setTranslatedFrom(source);
      if (filled.length > 0) setTab(filled[0]);
      const leftText = left.length > 0 ? ` Pas de traduction en ${left.map((locale) => LOCALE_NAMES[locale].toLowerCase()).join(", ")}.` : "";
      return {
        tone: left.length > 0 ? "error" : "ok",
        text: `Traduit en ${plural(filled.length, "langue")}. Relis chaque onglet, corrige si besoin, puis enregistre.${leftText}`,
      };
    });
  };

  const channels = announcement ? channelStates(announcement, progress) : null;
  const pushAsked = channels ? channels.push.state !== "off" : false;
  const emailAsked = channels ? channels.email.state !== "off" : false;

  const askPublish = () => {
    setAttempted(true);
    const blockers = publishBlockers(draft);
    if (blockers.length > 0) {
      onNotice({ tone: "error", text: `Pas encore publiable : ${blockers.join(" ")}` });
      return;
    }
    if (status === "published" && !((sendPush && !pushAsked) || (sendEmail && !emailAsked))) {
      onNotice({ tone: "error", text: "Coche la notification ou l'e-mail à envoyer." });
      return;
    }
    // The numbers of the confirmation are read again now: the page may have been open for a while
    void run("audience", async () => {
      const result = await getAnnouncementAudienceAction().catch(() => undefined);
      setConfirmation({ audience: result?.data?.audience ?? audience });
    });
  };

  const confirmPublish = () => {
    void run("publish", async () => {
      // The server publishes what is saved: the form is saved first when it changed (or was never saved)
      let current = announcement;
      if (!current || !draft.id || dirty) {
        const result = await saveNow();
        if (isNotice(result)) return result;
        onSaved(result);
        current = result;
      }
      const wasPublished = current.status === "published";
      const push = sendPush && !pushAsked;
      const email = sendEmail && !emailAsked;
      const result = await publishAnnouncementAction({ id: current.id, push, email });
      if (!result?.data) return failure(result, "L'annonce n'a pas été publiée.");
      setConfirmation(null);
      setSendPush(false);
      setSendEmail(false);
      return onPublished(result.data.announcement, result.data.progress, wasPublished);
    });
  };

  const resume = () => void run("resume", onResume);

  const unpublish = () => {
    if (!announcement) return;
    const question = `Retirer « ${announcement.content.fr.title} » de la cloche ? Les membres ne la verront plus.`;
    if (!window.confirm(`${question} Ce qui est déjà parti (notification, e-mail) reste reçu.`)) return;
    void run("unpublish", async () => {
      const result = await unpublishAnnouncementAction({ id: announcement.id });
      if (!result?.data) return failure(result, "L'annonce n'a pas été retirée.");
      onSaved(result.data.announcement);
      return { tone: "ok", text: "Annonce retirée de la cloche. Tu peux la publier à nouveau quand tu veux." };
    });
  };

  const remove = () => {
    if (!announcement) return;
    const live = announcement.status === "published" ? " Elle disparaîtra aussi de la cloche." : "";
    if (!window.confirm(`Supprimer définitivement « ${announcement.content.fr.title} » ?${live}`)) return;
    void run("delete", async () => {
      const result = await deleteAnnouncementAction({ id: announcement.id });
      if (!result?.data) return failure(result, "L'annonce n'a pas été supprimée.");
      onDeleted(announcement.id);
      return { tone: "ok", text: "Annonce supprimée." };
    });
  };

  const errorOf = (field: DraftField, locale?: AnnouncementLocale) =>
    issues.find((issue) => issue.field === field && (locale === undefined || issue.locale === locale));
  const staleTranslation = translatedFrom !== null && translatedFrom !== frenchSource(draft);

  return (
    <section aria-labelledby={`${formId}-title`} className="space-y-4 rounded-3xl border border-amber-300 bg-base-100 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-black" id={`${formId}-title`}>
            {announcement ? "Modifier l'annonce" : "Nouvelle annonce"}
          </h2>
          <p className="text-xs text-base-content/60">
            {status ? STATUS_LABELS[status] : "Pas encore enregistrée"}
            {dirty && <span className="ms-1 font-semibold text-amber-700 dark:text-amber-400">· modifications non enregistrées</span>}
          </p>
        </div>
        <button aria-label="Fermer le formulaire" className="btn btn-ghost btn-sm" disabled={busy} onClick={onClose} type="button">
          <X aria-hidden className="h-4 w-4" />
        </button>
      </div>

      <KindPicker disabled={busy} onChange={(kind) => change({ ...draft, kind })} value={draft.kind} />

      <div className="space-y-3">
        <TextField
          counter={{ length: draft.texts.fr.title.length, max: ANNOUNCEMENT_TITLE_MAX }}
          disabled={busy}
          error={errorOf("title", "fr")}
          label="Titre (français)"
          onChange={(value) => setText("fr", "title", value)}
          placeholder="Ex. Le Pilates arrive dans SahaFit"
          value={draft.texts.fr.title}
        />
        <TextArea
          counter={{ length: draft.texts.fr.body.length, max: ANNOUNCEMENT_BODY_MAX }}
          disabled={busy}
          error={errorOf("body", "fr")}
          hint="Texte simple : les retours à la ligne sont gardés, sans mise en forme."
          label="Texte (français)"
          onChange={(value) => setText("fr", "body", value)}
          value={draft.texts.fr.body}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          dir="ltr"
          disabled={busy}
          error={errorOf("linkUrl")}
          hint="Facultatif. Une page du site (ex. /pilates : sans /fr, elle s'ouvre dans la langue du membre) ou une adresse https://."
          inputMode="url"
          label="Lien"
          onChange={(value) => change({ ...draft, linkUrl: value })}
          placeholder="/pilates ou https://…"
          value={draft.linkUrl}
        />
        <div className="space-y-2">
          <TextField
            dir="ltr"
            disabled={busy}
            error={errorOf("imageUrl")}
            hint="Facultatif. Une adresse https:// (ex. un lien copié dans la Médiathèque)."
            inputMode="url"
            label="Image"
            onChange={(value) => change({ ...draft, imageUrl: value })}
            placeholder="https://…"
            value={draft.imageUrl}
          />
          <ImagePreview url={draft.imageUrl} />
        </div>
      </div>

      {draft.kind === "event" && (
        <div className="grid gap-3 rounded-2xl bg-base-200/60 p-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-bold text-base-content/70">
            <span className="flex items-center gap-1.5">
              <CalendarClock aria-hidden className="h-3.5 w-3.5" />
              Date et heure (heure de Paris)
            </span>
            <input
              aria-invalid={Boolean(errorOf("eventAt"))}
              className={cn("input input-bordered input-sm w-full", errorOf("eventAt") && "input-error")}
              disabled={busy}
              onChange={(event) => change({ ...draft, eventAt: event.target.value })}
              type="datetime-local"
              value={draft.eventAt}
            />
            <FieldMessage issue={errorOf("eventAt")} />
          </label>
          <TextField
            counter={{ length: draft.eventPlace.length, max: ANNOUNCEMENT_PLACE_MAX }}
            disabled={busy}
            error={errorOf("eventPlace")}
            hint="Ou, pour un événement en ligne, son lien dans le champ Lien."
            label="Lieu"
            onChange={(value) => change({ ...draft, eventPlace: value })}
            placeholder="Ex. Salle SahaFit, Paris 11e"
            value={draft.eventPlace}
          />
        </div>
      )}

      <Translations
        busy={busy}
        draft={draft}
        errorOf={errorOf}
        missing={missing}
        onTab={setTab}
        onText={setText}
        onTranslate={translate}
        running={running}
        stale={staleTranslation}
        tab={tab}
        waiting={waiting}
      />

      <div className="flex flex-wrap items-center gap-2">
        <button aria-disabled={busy} className={cn("btn btn-primary btn-sm", waiting)} disabled={!dirty} onClick={save} type="button">
          {running === "save" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <Save aria-hidden className="h-4 w-4" />}
          {status === "published" ? "Enregistrer les modifications" : status === "unpublished" ? "Enregistrer" : "Enregistrer le brouillon"}
        </button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={onClose} type="button">
          {dirty ? "Annuler" : "Fermer"}
        </button>
        {announcement && (
          <button aria-disabled={busy} className={cn("btn btn-ghost btn-sm ms-auto text-red-600", waiting)} onClick={() => !busy && remove()} type="button">
            {running === "delete" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <Trash2 aria-hidden className="h-4 w-4" />}
            Supprimer
          </button>
        )}
      </div>
      {status === "published" && dirty && (
        <p className="text-xs text-base-content/60">
          Elle est publiée : une fois enregistrées, les corrections s&apos;affichent tout de suite dans la cloche. Ce qui est déjà parti par
          notification ou e-mail n&apos;est pas renvoyé.
        </p>
      )}
      {/* Next to the buttons that caused it: on a phone the top of the page is out of view */}
      {notice && <NoticeBox notice={notice} />}

      <AnnouncementPublishPanel
        announcement={announcement}
        audience={audience}
        confirmation={confirmation}
        missingLocales={missing}
        onAskPublish={() => !busy && askPublish()}
        onCancelPublish={() => setConfirmation(null)}
        onConfirmPublish={() => !busy && confirmPublish()}
        onResume={() => !busy && resume()}
        onSendEmailChange={(value) => {
          setSendEmail(value);
          setConfirmation(null);
        }}
        onSendPushChange={(value) => {
          setSendPush(value);
          setConfirmation(null);
        }}
        onUnpublish={() => !busy && unpublish()}
        progress={progress}
        running={running}
        sendEmail={sendEmail}
        sendPush={sendPush}
        title={draft.texts.fr.title.trim()}
      />
    </section>
  );
}

export function NoticeBox({ notice }: { notice: Notice }) {
  return (
    <p
      className={cn(
        "rounded-2xl p-3 text-sm [overflow-wrap:anywhere]",
        notice.tone === "ok"
          ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100"
          : "bg-red-50 text-red-900 dark:bg-red-500/10 dark:text-red-100",
      )}
    >
      {notice.text}
    </p>
  );
}

interface KindPickerProps {
  value: AnnouncementKind;
  disabled: boolean;
  onChange: (kind: AnnouncementKind) => void;
}

function KindPicker({ value, disabled, onChange }: KindPickerProps) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-bold text-base-content/70" id="announcement-kind-label">
        Type
      </p>
      <div aria-labelledby="announcement-kind-label" className="grid grid-cols-3 gap-1 rounded-2xl bg-base-200 p-1" role="radiogroup">
        {ANNOUNCEMENT_KINDS.map((kind) => (
          <button
            aria-checked={kind === value}
            className={cn(
              "min-h-10 rounded-xl px-2 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60",
              kind === value ? "bg-amber-500 text-amber-950 shadow" : "text-base-content/80 hover:bg-base-100",
            )}
            disabled={disabled}
            key={kind}
            onClick={() => onChange(kind)}
            role="radio"
            type="button"
          >
            {KIND_LABELS[kind]}
          </button>
        ))}
      </div>
    </div>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  error?: DraftIssue;
  hint?: string;
  placeholder?: string;
  counter?: { length: number; max: number };
  dir?: "ltr" | "rtl";
  lang?: string;
  inputMode?: "url" | "text";
}

function Counter({ counter }: { counter?: FieldProps["counter"] }) {
  if (!counter) return null;
  return (
    <span className={cn("ms-auto font-normal tabular-nums", counter.length > counter.max ? "text-red-600" : "text-base-content/50")}>
      {counter.length}/{counter.max}
    </span>
  );
}

function FieldMessage({ issue, hint }: { issue?: DraftIssue; hint?: string }) {
  if (issue) return <span className="font-semibold text-red-600 dark:text-red-400">{issue.message}</span>;
  return hint ? <span className="font-normal text-base-content/60">{hint}</span> : null;
}

function TextField({ label, value, onChange, disabled, error, hint, placeholder, counter, dir, lang, inputMode }: FieldProps) {
  return (
    <label className="flex flex-col gap-1 text-xs font-bold text-base-content/70">
      <span className="flex items-center gap-2">
        {label}
        <Counter counter={counter} />
      </span>
      <input
        aria-invalid={Boolean(error)}
        className={cn("input input-bordered input-sm w-full text-base sm:text-sm", error && "input-error")}
        dir={dir}
        disabled={disabled}
        inputMode={inputMode}
        lang={lang}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        spellCheck={inputMode !== "url"}
        value={value}
      />
      <FieldMessage hint={hint} issue={error} />
    </label>
  );
}

function TextArea({ label, value, onChange, disabled, error, hint, placeholder, counter, dir, lang }: FieldProps) {
  return (
    <label className="flex flex-col gap-1 text-xs font-bold text-base-content/70">
      <span className="flex items-center gap-2">
        {label}
        <Counter counter={counter} />
      </span>
      <textarea
        aria-invalid={Boolean(error)}
        className={cn("textarea textarea-bordered min-h-36 w-full text-base leading-relaxed sm:text-sm", error && "textarea-error")}
        dir={dir}
        disabled={disabled}
        lang={lang}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={6}
        value={value}
      />
      <FieldMessage hint={hint} issue={error} />
    </label>
  );
}

/** The image as members will see it, or why it does not show (not https, or nothing at that address) */
function ImagePreview({ url }: { url: string }) {
  const safe = safeImageUrl(url);
  const [failed, setFailed] = useState<string | null>(null);
  if (!url.trim() || !safe) return null;
  if (failed === safe) {
    return (
      <p className="flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
        <ImageOff aria-hidden className="h-3.5 w-3.5" />
        Aucune image ne s&apos;affiche à cette adresse.
      </p>
    );
  }
  return (
    // A plain img: the address can be any https host, which next/image would have to list
    <img
      alt="Aperçu de l'image"
      className="max-h-48 w-full rounded-2xl border border-base-300 bg-base-200 object-cover"
      onError={() => setFailed(safe)}
      referrerPolicy="no-referrer"
      src={safe}
    />
  );
}

function Translations({
  draft,
  tab,
  missing,
  stale,
  busy,
  waiting,
  running,
  errorOf,
  onTab,
  onText,
  onTranslate,
}: {
  draft: AnnouncementDraft;
  tab: TranslatedLocale;
  missing: TranslatedLocale[];
  stale: boolean;
  busy: boolean;
  waiting: string;
  running: string | null;
  errorOf: (field: DraftField, locale?: AnnouncementLocale) => DraftIssue | undefined;
  onTab: (locale: TranslatedLocale) => void;
  onText: (locale: AnnouncementLocale, field: "title" | "body", value: string) => void;
  onTranslate: () => void;
}) {
  const tabsId = useId();
  const rtl = tab === "ar";
  const done = TRANSLATED_LOCALES.length - missing.length;

  return (
    <section aria-labelledby={`${tabsId}-heading`} className="space-y-3 rounded-2xl border border-base-300 p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-black" id={`${tabsId}-heading`}>
            <Languages aria-hidden className="h-4 w-4 text-amber-500" />
            Traductions
            <span className="text-xs font-semibold text-base-content/60">
              {done}/{TRANSLATED_LOCALES.length}
            </span>
          </h3>
          <p className="text-xs text-base-content/70">
            Une langue vide montre le texte en français. « Traduire » remplit les 6 langues avec l&apos;IA (jusqu&apos;à une minute) : relis
            avant de publier.
          </p>
        </div>
        <button aria-disabled={busy} className={cn("btn btn-outline btn-sm", waiting)} onClick={() => !busy && onTranslate()} type="button">
          {running === "translate" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <Languages aria-hidden className="h-4 w-4" />}
          {running === "translate" ? "Traduction…" : "Traduire"}
        </button>
      </div>
      {stale && (
        <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
          Le français a changé depuis la traduction : relis les autres langues, ou traduis à nouveau.
        </p>
      )}

      <div aria-label="Langues" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist">
        {TRANSLATED_LOCALES.map((locale) => {
          const empty = missing.includes(locale);
          const invalid = Boolean(errorOf("title", locale) || errorOf("body", locale));
          return (
            <button
              aria-controls={`${tabsId}-panel`}
              aria-selected={locale === tab}
              className={cn(
                "inline-flex flex-none items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold",
                locale === tab ? "border-amber-500 bg-amber-500 text-amber-950" : "border-base-300 text-base-content/80 hover:border-amber-400",
              )}
              id={`${tabsId}-tab-${locale}`}
              key={locale}
              onClick={() => onTab(locale)}
              role="tab"
              type="button"
            >
              {LOCALE_NAMES[locale]}
              {(empty || invalid) && (
                <span
                  aria-label={invalid ? "à corriger" : "à traduire"}
                  className={cn("h-2 w-2 rounded-full", invalid ? "bg-red-600" : "bg-base-content/30")}
                  role="img"
                />
              )}
            </button>
          );
        })}
      </div>

      <div aria-labelledby={`${tabsId}-tab-${tab}`} className="space-y-3" id={`${tabsId}-panel`} role="tabpanel">
        <TextField
          counter={{ length: draft.texts[tab].title.length, max: ANNOUNCEMENT_TITLE_MAX }}
          dir={rtl ? "rtl" : "ltr"}
          disabled={busy}
          error={errorOf("title", tab)}
          label={`Titre (${LOCALE_NAMES[tab].toLowerCase()})`}
          lang={tab}
          onChange={(value) => onText(tab, "title", value)}
          value={draft.texts[tab].title}
        />
        <TextArea
          counter={{ length: draft.texts[tab].body.length, max: ANNOUNCEMENT_BODY_MAX }}
          dir={rtl ? "rtl" : "ltr"}
          disabled={busy}
          error={errorOf("body", tab)}
          label={`Texte (${LOCALE_NAMES[tab].toLowerCase()})`}
          lang={tab}
          onChange={(value) => onText(tab, "body", value)}
          value={draft.texts[tab].body}
        />
        {draft.texts[tab].title.trim() !== "" && draft.texts[tab].body.trim() === "" && (
          <p className="text-xs text-base-content/60">Sans texte, cette langue montre encore la version française.</p>
        )}
      </div>
    </section>
  );
}
