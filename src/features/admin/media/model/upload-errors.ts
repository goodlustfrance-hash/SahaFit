/**
 * French messages for everything that can stop an admin upload: the rules checked before sending (upload-rules.ts) and
 * the errors of the Vercel Blob SDK, which only carry English messages (no codes reach the browser). Pure module.
 */
import { MAX_UPLOAD_BYTES, formatBytes } from "./upload-rules";

import type { MediaKind, UploadRuleError } from "./upload-rules";

export type UploadErrorCode =
  | UploadRuleError
  | "REFUSED_BY_SERVER"
  | "TOKEN_EXPIRED"
  | "STORE_UNAVAILABLE"
  | "SERVICE_BUSY"
  | "ABORTED"
  | "NETWORK"
  | "UNKNOWN";

/** Code of an error thrown by upload() from @vercel/blob/client (matched on its message, the only thing it exposes). */
export function uploadErrorCodeOf(error: unknown): UploadErrorCode {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (name === "AbortError" || /request was aborted|user aborted/i.test(message)) return "ABORTED";
  // The token route answered with an error: not an admin session any more, storage not set up, or a refused pathname
  if (/retrieve the client token/i.test(message)) return "REFUSED_BY_SERVER";
  if (/client token has expired/i.test(message)) return "TOKEN_EXPIRED";
  if (/file is too large|exceeds the maximum allowed size/i.test(message)) return "TOO_LARGE";
  if (/content type mismatch/i.test(message)) return "UNSUPPORTED_TYPE";
  if (/pathname mismatch/i.test(message)) return "REFUSED_BY_SERVER";
  if (/store does not exist|store has been suspended|access denied/i.test(message)) return "STORE_UNAVAILABLE";
  if (/too many requests|currently not available/i.test(message)) return "SERVICE_BUSY";
  if (/network|failed to fetch|load failed|timed out|offline/i.test(message)) return "NETWORK";
  return "UNKNOWN";
}

const KIND_LABEL: Record<MediaKind, string> = { image: "une photo", video: "une vidéo" };

/** Message shown under the upload button. `kind` is the kind of the file (or of the button) when known. */
export function uploadErrorMessage(code: UploadErrorCode, kind?: MediaKind | null): string {
  switch (code) {
    case "EMPTY_FILE":
      return "Ce fichier est vide.";
    case "UNSUPPORTED_TYPE":
      return "Format non pris en charge. Photos : JPG, PNG, WebP, GIF, AVIF. Vidéos : MP4, WebM, MOV.";
    case "WRONG_KIND":
      return kind === "image"
        ? "Ce bouton attend une vidéo (MP4, WebM ou MOV) : utilise le bouton photo pour une image."
        : "Ce bouton attend une photo ou un GIF (JPG, PNG, WebP, GIF, AVIF) : utilise le bouton vidéo pour une vidéo.";
    case "TOO_LARGE":
      return kind
        ? `Fichier trop lourd : ${formatBytes(MAX_UPLOAD_BYTES[kind])} maximum pour ${KIND_LABEL[kind]}.`
        : `Fichier trop lourd : ${formatBytes(MAX_UPLOAD_BYTES.image)} maximum pour une photo, ` +
            `${formatBytes(MAX_UPLOAD_BYTES.video)} pour une vidéo.`;
    case "REFUSED_BY_SERVER":
      return "Envoi refusé par le serveur : reconnecte-toi avec le compte administrateur, et vérifie le stockage (page Médiathèque).";
    case "TOKEN_EXPIRED":
      return "L'autorisation d'envoi a expiré : relance l'import.";
    case "STORE_UNAVAILABLE":
      return "Stockage Vercel Blob introuvable, suspendu ou jeton invalide : voir la page Médiathèque.";
    case "SERVICE_BUSY":
      return "Le service de stockage est momentanément indisponible : réessaie dans un instant.";
    case "ABORTED":
      return "Envoi annulé.";
    case "NETWORK":
      return "Connexion perdue pendant l'envoi : vérifie le réseau et réessaie.";
    default:
      return "Envoi impossible, réessaie.";
  }
}
