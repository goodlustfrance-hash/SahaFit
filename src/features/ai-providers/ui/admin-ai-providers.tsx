"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  CircleAlert,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
  Zap,
} from "lucide-react";

import { PROVIDER_INFO, PROVIDER_KINDS, isProviderKind } from "../model/provider-kinds";
import {
  deleteAiProviderAction,
  moveAiProviderAction,
  saveAiProviderAction,
  setAiProviderEnabledAction,
  testAiProviderAction,
  testAiProviderDraftAction,
  testEnvProviderAction,
} from "../actions/ai-provider.actions";

import type { ProviderKind } from "../model/provider-kinds";

export interface AiProviderRow {
  id: string;
  kind: string;
  label: string | null;
  model: string;
  apiKeyHint: string;
  enabled: boolean;
  vision: boolean;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  lastTestMessage: string | null;
}

/** "form": the result of the form's buttons, shown under them; "page": the others, at the top of the list */
type Notice = { tone: "ok" | "error"; text: string; place?: "form" | "page" } | null;

interface Draft {
  id?: string;
  kind: ProviderKind;
  label: string;
  model: string;
  apiKey: string;
  vision: boolean;
  enabled: boolean;
}

const newDraft = (kind: ProviderKind = "openai"): Draft => ({
  kind,
  label: "",
  model: PROVIDER_INFO[kind].defaultModel,
  apiKey: "",
  vision: PROVIDER_INFO[kind].vision,
  enabled: PROVIDER_INFO[kind].enabledByDefault ?? true,
});

const when = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(iso));
const nameOf = (kind: string) => (isProviderKind(kind) ? PROVIDER_INFO[kind].name : kind);

/** Admin → Fournisseurs IA: the AI keys, in the order they are tried, and the form to add or change one. */
export function AdminAiProviders({ rows, envKeySet }: { rows: AiProviderRow[]; envKeySet: boolean }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [draft, setDraft] = useState<Draft | null>(rows.length === 0 ? newDraft() : null);
  const [running, setRunning] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const runningRef = useRef<string | null>(null);
  const pageNoticeRef = useRef<HTMLParagraphElement>(null);
  const reload = () => startTransition(() => router.refresh());

  // A message at the top of the page is brought into view (the button that caused it may be further down)
  useEffect(() => {
    if (notice && notice.place !== "form") pageNoticeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [notice]);

  // Buttons are not disabled while an action runs (the focused one would lose the keyboard focus): a second click is
  // ignored here instead
  const run = async (key: string, task: () => Promise<Notice | void>, place: "form" | "page" = "page") => {
    if (runningRef.current) return;
    runningRef.current = key;
    setRunning(key);
    setNotice(null);
    try {
      const result = await task();
      if (result) setNotice({ place, ...result });
    } catch {
      setNotice({ tone: "error", text: "L'action n'a pas abouti. Rechargez la page pour voir où elle en est.", place });
      reload();
    }
    runningRef.current = null;
    setRunning(null);
  };

  const failure = (result: { serverError?: string; validationErrors?: unknown } | undefined, fallback: string): Notice => ({
    tone: "error",
    text: result?.serverError ?? (result?.validationErrors ? "Vérifiez la clé (sans espace) et le nom du modèle." : fallback),
  });

  const testDraft = () =>
    run(
      "draft-test",
      async () => {
        if (!draft) return;
        const result = await testAiProviderDraftAction({
          kind: draft.kind,
          model: draft.model,
          apiKey: draft.apiKey,
          vision: draft.vision,
        });
        if (!result?.data) return failure(result, "Le test n'a pas pu être lancé.");
        return { tone: result.data.ok ? "ok" : "error", text: `${result.data.message} (${result.data.latencyMs} ms)` };
      },
      "form",
    );

  const save = () =>
    run(
      "draft-save",
      async () => {
        if (!draft) return;
        const result = await saveAiProviderAction({ ...draft, label: draft.label || undefined });
        if (!result?.data) return failure(result, "La clé n'a pas été enregistrée.");
        setDraft(null);
        reload();
        return { tone: result.data.ok ? "ok" : "error", text: `Clé enregistrée. Test : ${result.data.message}`, place: "page" };
      },
      "form",
    );

  const test = (row: AiProviderRow) =>
    run(`test-${row.id}`, async () => {
      const result = await testAiProviderAction({ id: row.id });
      if (!result?.data) return failure(result, "Le test n'a pas pu être lancé.");
      reload();
      return { tone: result.data.ok ? "ok" : "error", text: `${nameOf(row.kind)} : ${result.data.message} (${result.data.latencyMs} ms)` };
    });

  const testEnv = () =>
    run("test-env", async () => {
      const result = await testEnvProviderAction();
      if (!result?.data) return failure(result, "Le test n'a pas pu être lancé.");
      return { tone: result.data.ok ? "ok" : "error", text: `Clé Vercel : ${result.data.message}` };
    });

  const toggle = (row: AiProviderRow) =>
    run(`toggle-${row.id}`, async () => {
      const result = await setAiProviderEnabledAction({ id: row.id, enabled: !row.enabled });
      if (!result?.data) return failure(result, "La clé n'a pas été modifiée.");
      reload();
    });

  const move = (row: AiProviderRow, direction: "up" | "down") =>
    run(`move-${row.id}`, async () => {
      const result = await moveAiProviderAction({ id: row.id, direction });
      if (!result?.data) return failure(result, "L'ordre n'a pas été modifié.");
      reload();
    });

  const remove = (row: AiProviderRow) => {
    if (!window.confirm(`Supprimer la clé ${nameOf(row.kind)} (…${row.apiKeyHint}) ?`)) return;
    void run(`delete-${row.id}`, async () => {
      const result = await deleteAiProviderAction({ id: row.id });
      if (!result?.data) return failure(result, "La clé n'a pas été supprimée.");
      reload();
      return { tone: "ok", text: "Clé supprimée." };
    });
  };

  const edit = (row: AiProviderRow) => {
    const kind = isProviderKind(row.kind) ? row.kind : "openai";
    setDraft({ id: row.id, kind, label: row.label ?? "", model: row.model, apiKey: "", vision: row.vision, enabled: row.enabled });
    setNotice(null);
  };

  const busy = running !== null;
  const activeCount = rows.filter((row) => row.enabled).length;
  const card = "rounded-3xl border border-base-300 bg-base-100 p-4 sm:p-5";
  // Looks disabled while an action runs, but keeps the focus (see run)
  const waiting = busy ? "opacity-50 cursor-wait" : "";
  const keyName = (row: AiProviderRow) => `${nameOf(row.kind)}${row.label ? ` ${row.label}` : ""} (…${row.apiKeyHint})`;

  return (
    <div className="space-y-5">
      {/* Always present, so that screen readers announce each new message */}
      <p aria-live="polite" className="sr-only">
        {notice?.text ?? ""}
      </p>
      {notice && notice.place !== "form" && <NoticeBox notice={notice} ref={pageNoticeRef} />}

      <section className={card}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-black">Ordre d&apos;utilisation</h2>
            <p className="text-sm text-base-content/70">
              {activeCount > 0
                ? `${activeCount} clé${activeCount > 1 ? "s" : ""} active${activeCount > 1 ? "s" : ""}, essayée${activeCount > 1 ? "s" : ""} de haut en bas.`
                : "Aucune clé ajoutée pour l'instant."}
            </p>
          </div>
          {!draft && (
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => setDraft(newDraft())} type="button">
              <Plus aria-hidden className="h-4 w-4" />
              Ajouter une clé
            </button>
          )}
        </div>

        <ol className="space-y-2">
          {rows.map((row, index) => (
            <li
              className={`rounded-2xl border p-3 ${row.enabled ? "border-base-300" : "border-dashed border-base-300 opacity-60"}`}
              key={row.id}
            >
              <div className="flex flex-wrap items-start gap-3">
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-amber-100 text-sm font-black text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">
                    {nameOf(row.kind)}
                    {row.label ? <span className="font-normal text-base-content/70"> · {row.label}</span> : null}
                  </p>
                  <p className="break-words text-sm text-base-content/70">
                    {row.model} · clé …{row.apiKeyHint}
                    {row.vision ? " · Photos" : " · Sans photos"}
                    {row.enabled ? "" : " · Désactivée"}
                  </p>
                  {row.lastTestAt && (
                    <p
                      className={`mt-1 break-words text-xs ${row.lastTestOk ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}
                    >
                      {row.lastTestOk ? "✓" : "✗"} {when(row.lastTestAt)} : {row.lastTestMessage}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    aria-disabled={busy}
                    aria-label={`Monter ${keyName(row)}`}
                    className={`btn btn-ghost btn-xs ${waiting}`}
                    disabled={index === 0}
                    onClick={() => move(row, "up")}
                    type="button"
                  >
                    <ArrowUp aria-hidden className="h-4 w-4" />
                  </button>
                  <button
                    aria-disabled={busy}
                    aria-label={`Descendre ${keyName(row)}`}
                    className={`btn btn-ghost btn-xs ${waiting}`}
                    disabled={index === rows.length - 1}
                    onClick={() => move(row, "down")}
                    type="button"
                  >
                    <ArrowDown aria-hidden className="h-4 w-4" />
                  </button>
                  <button
                    aria-disabled={busy}
                    aria-label={`Tester ${keyName(row)}`}
                    className={`btn btn-outline btn-xs ${waiting}`}
                    onClick={() => test(row)}
                    type="button"
                  >
                    {running === `test-${row.id}` ? (
                      <LoaderCircle aria-hidden className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Zap aria-hidden className="h-3.5 w-3.5" />
                    )}
                    Tester
                  </button>
                  <label className="label cursor-pointer gap-1 px-1 py-0 text-xs">
                    <input
                      aria-disabled={busy}
                      aria-label={`Active : ${keyName(row)}`}
                      checked={row.enabled}
                      className={`toggle toggle-success toggle-xs ${waiting}`}
                      onChange={() => toggle(row)}
                      type="checkbox"
                    />
                    {/* The word only from tablet width: on a phone the row's buttons then fit on one line */}
                    <span className="sr-only sm:not-sr-only">Active</span>
                  </label>
                  <button
                    aria-disabled={busy}
                    aria-label={`Modifier ${keyName(row)}`}
                    className={`btn btn-ghost btn-xs ${waiting}`}
                    onClick={() => !busy && edit(row)}
                    type="button"
                  >
                    <Pencil aria-hidden className="h-4 w-4" />
                  </button>
                  <button
                    aria-disabled={busy}
                    aria-label={`Supprimer ${keyName(row)}`}
                    className={`btn btn-ghost btn-xs text-red-600 ${waiting}`}
                    onClick={() => !busy && remove(row)}
                    type="button"
                  >
                    <Trash2 aria-hidden className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </li>
          ))}

          <li className="rounded-2xl border border-dashed border-base-300 p-3">
            <div className="flex flex-wrap items-center gap-3">
              <KeyRound aria-hidden className="h-5 w-5 flex-none text-base-content/60" />
              <div className="min-w-0 flex-1">
                <p className="font-bold">Clé Vercel ANTHROPIC_API_KEY · dernier secours</p>
                <p className="text-sm text-base-content/70">
                  {envKeySet
                    ? "Définie : utilisée en dernier si toutes les clés ci-dessus échouent (modèle Claude Haiku 4.5)."
                    : "Non définie sur Vercel : seules les clés ci-dessus sont utilisées."}
                </p>
              </div>
              {envKeySet && (
                <button
                  aria-disabled={busy}
                  aria-label="Tester la clé Vercel"
                  className={`btn btn-outline btn-xs ${waiting}`}
                  onClick={testEnv}
                  type="button"
                >
                  {running === "test-env" ? (
                    <LoaderCircle aria-hidden className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Zap aria-hidden className="h-3.5 w-3.5" />
                  )}
                  Tester
                </button>
              )}
            </div>
          </li>
        </ol>
      </section>

      {draft && (
        <DraftForm
          busy={busy}
          draft={draft}
          notice={notice?.place === "form" ? notice : null}
          onCancel={() => {
            setDraft(null);
            setNotice(null);
          }}
          onChange={setDraft}
          onSave={save}
          onTest={testDraft}
          running={running}
        />
      )}

      <p className="text-xs text-base-content/60">
        Les clés sont chiffrées dans la base et ne sont jamais réaffichées (seuls leurs 4 derniers caractères). Une modification est prise
        en compte en moins d&apos;une minute. La politique de confidentialité liste ces fournisseurs : n&apos;en utilisez pas d&apos;autre
        sans la mettre à jour.
      </p>
    </div>
  );
}

function NoticeBox({ notice, ref }: { notice: NonNullable<Notice>; ref?: React.Ref<HTMLParagraphElement> }) {
  return (
    <p
      className={`flex items-start gap-2 rounded-2xl p-3 text-sm ${notice.tone === "ok" ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100" : "bg-red-50 text-red-900 dark:bg-red-500/10 dark:text-red-100"}`}
      ref={ref}
    >
      {notice.tone === "ok" ? (
        <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
      ) : (
        <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 flex-none" />
      )}
      {/* Provider messages can hold long words (JSON, addresses): they break anywhere rather than overflow */}
      <span className="min-w-0 [overflow-wrap:anywhere]">{notice.text}</span>
    </p>
  );
}

function DraftForm({
  draft,
  busy,
  running,
  notice,
  onChange,
  onTest,
  onSave,
  onCancel,
}: {
  draft: Draft;
  busy: boolean;
  running: string | null;
  notice: Notice;
  onChange: (draft: Draft) => void;
  onTest: () => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const info = PROVIDER_INFO[draft.kind];
  const field = "flex flex-col gap-1 text-xs font-bold text-base-content/70";
  const keyRequired = !draft.id;
  const canTest = draft.apiKey.trim().length >= 8 && draft.model.trim().length > 0;
  const canSave = draft.model.trim().length > 0 && (!keyRequired || canTest);

  return (
    <section className="rounded-3xl border border-amber-300 bg-base-100 p-4 sm:p-5">
      <h2 className="mb-3 text-lg font-black">{draft.id ? "Modifier la clé" : "Ajouter une clé"}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={field}>
          Fournisseur
          <select
            className="select select-bordered select-sm"
            disabled={busy}
            onChange={(event) => {
              const kind = event.target.value as ProviderKind;
              onChange({
                ...draft,
                kind,
                model: PROVIDER_INFO[kind].defaultModel,
                vision: PROVIDER_INFO[kind].vision,
                enabled: PROVIDER_INFO[kind].enabledByDefault ?? true,
              });
            }}
            value={draft.kind}
          >
            {PROVIDER_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {PROVIDER_INFO[kind].name}
              </option>
            ))}
          </select>
        </label>
        <label className={field}>
          Modèle
          <input
            className="input input-bordered input-sm font-mono"
            disabled={busy}
            list={`models-${draft.kind}`}
            onChange={(event) => onChange({ ...draft, model: event.target.value })}
            spellCheck={false}
            value={draft.model}
          />
          <datalist id={`models-${draft.kind}`}>
            {info.suggestedModels.map((model) => (
              <option key={model} value={model} />
            ))}
          </datalist>
        </label>
        <label className={field}>
          {draft.id ? "Nouvelle clé (vide = garder l'actuelle)" : "Clé API"}
          {/* A text field shown as dots, not a password field: browsers must neither fill it with the admin's password nor
              offer to save the key */}
          <input
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="input input-bordered input-sm font-mono"
            data-1p-ignore
            data-lpignore="true"
            disabled={busy}
            name="ai-provider-api-key"
            onChange={(event) => onChange({ ...draft, apiKey: event.target.value.trim() })}
            placeholder={draft.id ? "••••••••" : "Collez la clé ici"}
            spellCheck={false}
            style={{ WebkitTextSecurity: "disc" } as React.CSSProperties}
            type="text"
            value={draft.apiKey}
          />
        </label>
        <label className={field}>
          Nom (facultatif)
          <input
            className="input input-bordered input-sm"
            disabled={busy}
            maxLength={60}
            onChange={(event) => onChange({ ...draft, label: event.target.value })}
            placeholder="Ex. compte principal"
            value={draft.label}
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        <label className="label cursor-pointer items-start gap-2 whitespace-normal py-0">
          <input
            checked={draft.vision}
            className="checkbox checkbox-sm"
            disabled={busy}
            onChange={(event) => onChange({ ...draft, vision: event.target.checked })}
            type="checkbox"
          />
          Photos (Chef IA) : ce modèle lit les images
        </label>
        <label className="label cursor-pointer items-start gap-2 whitespace-normal py-0">
          <input
            checked={draft.enabled}
            className="checkbox checkbox-sm"
            disabled={busy}
            onChange={(event) => onChange({ ...draft, enabled: event.target.checked })}
            type="checkbox"
          />
          Active
        </label>
      </div>

      <div className="mt-3 space-y-1 text-xs text-base-content/70">
        <p>
          Données traitées : {info.region}.{" "}
          <a className="link inline-flex items-center gap-0.5" href={info.keysUrl} rel="noreferrer" target="_blank">
            Créer une clé <ExternalLink aria-hidden className="h-3 w-3" />
          </a>
        </p>
        {info.warning && <p className="font-semibold text-amber-700 dark:text-amber-400">⚠ {info.warning}</p>}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          aria-disabled={busy}
          className={`btn btn-outline btn-sm ${busy ? "cursor-wait opacity-50" : ""}`}
          disabled={!canTest}
          onClick={onTest}
          type="button"
        >
          {running === "draft-test" ? (
            <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />
          ) : (
            <Zap aria-hidden className="h-4 w-4" />
          )}
          Tester la clé
        </button>
        <button
          aria-disabled={busy}
          className={`btn btn-primary btn-sm ${busy ? "cursor-wait opacity-50" : ""}`}
          disabled={!canSave}
          onClick={onSave}
          type="button"
        >
          {running === "draft-save" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : null}
          Enregistrer
        </button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={onCancel} type="button">
          Annuler
        </button>
      </div>
      {/* Next to the buttons that caused it: on a phone the top of the page is out of view */}
      {notice && (
        <div className="mt-3">
          <NoticeBox notice={notice} />
        </div>
      )}
    </section>
  );
}
