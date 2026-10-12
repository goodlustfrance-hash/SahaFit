"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CloudUpload, Copy, ExternalLink, Trash2, X } from "lucide-react";

import { ACCEPT_ANY_MEDIA, MAX_UPLOAD_BYTES, formatBytes } from "../model/upload-rules";
import { uploadFailureMessage, uploadMedia } from "../lib/upload-media";
import { deleteMediaAction } from "../actions/delete-media.action";

import type { MediaFolder, MediaKind } from "../model/upload-rules";
import type { StoredMedia } from "../lib/media-storage";

export interface LibraryMediaItem extends StoredMedia {
  /** Names of the exercises using this file as video or photo. */
  usedBy: string[];
}

interface MediaLibraryProps {
  items: LibraryMediaItem[];
  /** True when the store holds more files than the page read. */
  truncated: boolean;
}

interface UploadRow {
  id: number;
  name: string;
  status: "waiting" | "uploading" | "done" | "error" | "cancelled";
  progress: number;
  message?: string;
  url?: string;
}

type KindFilter = "all" | MediaKind;

const KIND_FILTERS: { value: KindFilter; label: string }[] = [
  { value: "all", label: "Tout" },
  { value: "image", label: "Photos et GIF" },
  { value: "video", label: "Vidéos" },
];

const FOLDER_LABELS: Record<MediaFolder, string> = { exercises: "Exercices", library: "Médiathèque" };

// Fixed time zone: the server render and the phone show the same date (no hydration mismatch), in the owner's time
const DATE_FORMAT = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" });

const DELETE_ERRORS: Record<string, string> = {
  FORBIDDEN: "Réservé à l'administrateur.",
  STORAGE_NOT_CONFIGURED: "Le stockage n'est pas configuré.",
  INVALID_URL: "Ce lien n'est pas un fichier du stockage.",
  DELETE_FAILED: "Le stockage a refusé la suppression, réessaie.",
  PROTECTED_FILE: "Fichier de l'app Android (APK ou latest.json) : il ne se supprime pas d'ici.",
};

async function copyLink(url: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    // No clipboard API (plain http on the local network, old browser): let the admin copy it by hand
    window.prompt("Copie le lien :", url);
    return false;
  }
}

/** Upload zone (several files at once) and the grid of every stored file, newest first. */
export function MediaLibrary({ items, truncated }: MediaLibraryProps) {
  const router = useRouter();
  const [rows, setRows] = useState<UploadRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const nextId = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const updateRow = (id: number, patch: Partial<UploadRow>) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  // One file after the other: steady progress on a phone connection, and no rate limit from the store
  const uploadFiles = async (files: File[]) => {
    if (files.length === 0 || busy) return;
    const queued: UploadRow[] = files.map((file) => ({ id: nextId.current++, name: file.name, status: "waiting", progress: 0 }));
    setRows((current) => [...queued, ...current.filter((row) => row.status !== "done" && row.status !== "cancelled")]);
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    let uploaded = 0;
    for (const [index, file] of files.entries()) {
      const { id } = queued[index];
      if (controller.signal.aborted) {
        updateRow(id, { status: "cancelled" });
        continue;
      }
      updateRow(id, { status: "uploading" });
      try {
        const media = await uploadMedia(file, {
          folder: "library",
          signal: controller.signal,
          onProgress: (progress) => updateRow(id, { progress }),
        });
        updateRow(id, { status: "done", progress: 100, url: media.url });
        uploaded++;
      } catch (error) {
        updateRow(id, controller.signal.aborted ? { status: "cancelled" } : { status: "error", message: uploadFailureMessage(error) });
      }
    }
    abortRef.current = null;
    setBusy(false);
    if (uploaded > 0) router.refresh();
  };

  const handleInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    void uploadFiles(files);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void uploadFiles(Array.from(event.dataTransfer.files));
  };

  const visible = kindFilter === "all" ? items : items.filter((item) => item.kind === kindFilter);
  const countOf = (value: KindFilter) => (value === "all" ? items.length : items.filter((item) => item.kind === value).length);

  return (
    <div className="min-w-0 space-y-6">
      <div
        className={`rounded-xl border-2 border-dashed p-4 text-center transition-colors sm:p-6 ${dragging ? "border-primary bg-primary/5" : "border-base-300"}`}
        onDragLeave={() => setDragging(false)}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDrop={handleDrop}
      >
        <CloudUpload aria-hidden className="mx-auto h-8 w-8 text-base-content/50" />
        <p className="mt-2 text-sm">
          <span className="hidden sm:inline">Glisse ici des photos ou des vidéos, ou choisis-les :</span>
          <span className="sm:hidden">Photos ou vidéos de ton téléphone :</span>
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {/* A label around the input opens the file picker natively on every phone (no scripted click) */}
          <label
            aria-disabled={busy}
            className={`btn btn-primary btn-sm focus-within:outline focus-within:outline-2 focus-within:outline-primary ${busy ? "btn-disabled" : ""}`}
          >
            <input accept={ACCEPT_ANY_MEDIA} className="sr-only" disabled={busy} multiple onChange={handleInput} type="file" />
            {busy ? "Envoi en cours…" : "Choisir des fichiers"}
          </label>
          {busy && (
            <button className="btn btn-ghost btn-sm" onClick={() => abortRef.current?.abort()} type="button">
              <X aria-hidden className="h-4 w-4" />
              Annuler
            </button>
          )}
        </div>
        <p className="mt-3 text-xs text-base-content/60">
          Photos JPG, PNG, WebP, GIF, AVIF jusqu&apos;à {formatBytes(MAX_UPLOAD_BYTES.image)} (les grandes photos sont réduites à 1600 px).
          Vidéos MP4, WebM, MOV jusqu&apos;à {formatBytes(MAX_UPLOAD_BYTES.video)} : le MP4 se lit partout.
        </p>
      </div>

      {rows.length > 0 && (
        <section aria-label="Envois" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Envois</h2>
            {!busy && (
              <button className="btn btn-ghost btn-xs" onClick={() => setRows([])} type="button">
                Effacer la liste
              </button>
            )}
          </div>
          <ul className="space-y-2">
            {rows.map((row) => (
              <UploadRowItem key={row.id} row={row} />
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Fichiers" className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {KIND_FILTERS.map(({ value, label }) => (
            <button
              aria-pressed={value === kindFilter}
              className={`btn btn-sm rounded-full ${value === kindFilter ? "btn-primary" : "btn-outline"}`}
              key={value}
              onClick={() => setKindFilter(value)}
              type="button"
            >
              {label} ({countOf(value)})
            </button>
          ))}
        </div>
        {truncated && (
          <p className="text-xs text-warning">Le stockage contient plus de fichiers que cette page n&apos;en lit : seuls les premiers sont triés et affichés.</p>
        )}
        {visible.length === 0 ? (
          <p className="rounded-xl bg-base-200 p-6 text-center text-sm text-base-content/60">
            {items.length === 0 ? "Aucun fichier pour l'instant : importes-en un ci-dessus." : "Aucun fichier de ce type."}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visible.map((item) => (
              <MediaCard item={item} key={item.url} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function UploadRowItem({ row }: { row: UploadRow }) {
  const [copied, setCopied] = useState(false);
  const status =
    row.status === "waiting"
      ? "En attente"
      : row.status === "uploading"
        ? `${row.progress} %`
        : row.status === "done"
          ? "Importé"
          : row.status === "cancelled"
            ? "Annulé"
            : "Échec";

  return (
    <li className="min-w-0 rounded-lg bg-base-200 p-2 text-sm">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="min-w-0 truncate">{row.name}</span>
        <span className={`flex-none text-xs ${row.status === "error" ? "text-error" : row.status === "done" ? "text-success" : "text-base-content/60"}`}>
          {status}
        </span>
      </div>
      {row.status === "uploading" && (
        <progress aria-label={`Envoi de ${row.name}`} className="progress progress-primary mt-1 block w-full" max={100} value={row.progress} />
      )}
      {row.status === "error" && row.message && <p className="mt-1 break-words text-xs text-error">{row.message}</p>}
      {row.status === "done" && row.url && (
        <button
          className="btn btn-ghost btn-xs mt-1"
          onClick={async () => setCopied(await copyLink(row.url ?? ""))}
          type="button"
        >
          {copied ? <Check aria-hidden className="h-3.5 w-3.5" /> : <Copy aria-hidden className="h-3.5 w-3.5" />}
          {copied ? "Lien copié" : "Copier le lien"}
        </button>
      )}
    </li>
  );
}

function MediaCard({ item }: { item: LibraryMediaItem }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCopy = async () => {
    const ok = await copyLink(item.url);
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 2000);
  };

  const handleDelete = async () => {
    const question = item.usedBy.length
      ? `Ce fichier est utilisé par : ${item.usedBy.join(", ")}.\nCes contenus n'auront plus ce média.\n\nSupprimer quand même ?`
      : `Supprimer définitivement « ${item.name} » ?`;
    if (!window.confirm(question)) return;
    setDeleting(true);
    setError(null);
    const result = await deleteMediaAction({ url: item.url }).catch(() => null);
    if (result?.data) {
      router.refresh();
    } else {
      setError(DELETE_ERRORS[result?.serverError ?? ""] ?? "Suppression impossible.");
      setDeleting(false);
    }
  };

  return (
    <li className={`flex min-w-0 gap-3 rounded-xl border border-base-300 bg-base-100 p-2 sm:flex-col sm:p-3 ${deleting ? "opacity-50" : ""}`}>
      <div className="h-24 w-24 flex-none overflow-hidden rounded-lg bg-black sm:aspect-video sm:h-auto sm:w-full">
        {item.kind === "image" ? (
          // Plain img: animated GIFs must play, and thumbnails are the stored files themselves
          <img alt="" className="h-full w-full object-cover" loading="lazy" src={item.url} />
        ) : item.kind === "video" ? (
          // "#t=0.1": iPhones show the first frame instead of a black box
          <video className="h-full w-full object-cover" controls muted playsInline preload="metadata" src={`${item.url}#t=0.1`} />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-white/70">Fichier</div>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-sm font-medium" title={item.pathname}>
          {item.name}
        </p>
        <p className="text-xs text-base-content/60">
          {formatBytes(item.size)} · {DATE_FORMAT.format(new Date(item.uploadedAt))}
          {item.folder && ` · ${FOLDER_LABELS[item.folder]}`}
        </p>
        {item.usedBy.length > 0 && <p className="line-clamp-2 text-xs text-success">Utilisé : {item.usedBy.join(", ")}</p>}
        <div className="flex flex-wrap gap-1.5 pt-1">
          <button className="btn btn-outline btn-xs" onClick={handleCopy} type="button">
            {copied ? <Check aria-hidden className="h-3.5 w-3.5" /> : <Copy aria-hidden className="h-3.5 w-3.5" />}
            {copied ? "Lien copié" : "Copier le lien"}
          </button>
          <a aria-label={`Ouvrir ${item.name}`} className="btn btn-ghost btn-xs" href={item.url} rel="noreferrer" target="_blank">
            <ExternalLink aria-hidden className="h-3.5 w-3.5" />
            <span className="hidden min-[400px]:inline">Ouvrir</span>
          </a>
          <button className="btn btn-ghost btn-xs text-error" disabled={deleting} onClick={handleDelete} type="button">
            <Trash2 aria-hidden className="h-3.5 w-3.5" />
            {deleting ? "Suppression…" : "Supprimer"}
          </button>
        </div>
        {error && <p className="break-words text-xs text-error">{error}</p>}
      </div>
    </li>
  );
}
