/**
 * A failed call to an AI provider, whatever its API, sorted by what it means for SahaFit: whether the next key should
 * be tried, and what the member is told.
 */
export type AiFailureReason =
  /** Key refused, revoked or without access to the model */
  | "auth"
  /** No credit left on the account */
  | "quota"
  /** Too many requests right now */
  | "rate_limit"
  /** The model name does not exist for this key */
  | "model"
  /** The provider rejected the request (a parameter this model does not take) */
  | "bad_request"
  /** Provider overloaded, down or too slow */
  | "unavailable"
  /** The model declined to answer (safety): another provider is not asked to answer instead */
  | "refused"
  /** The answer was empty or did not match the expected JSON */
  | "bad_output"
  /** The member stopped the request */
  | "aborted";

export class AiProviderError extends Error {
  constructor(
    readonly reason: AiFailureReason,
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** The next key is tried for everything but a refusal and a request the member stopped. */
export const shouldTryNextProvider = (error: AiProviderError): boolean => error.reason !== "refused" && error.reason !== "aborted";

/** Anything that looks like an API key in a provider's error text ("Incorrect API key provided: sk-proj-…") */
const KEY_LIKE = /\b(?:sk|pk|rk|gsk|xai)[-_][-_A-Za-z0-9*.…]{5,}[-_A-Za-z0-9*…]|\bAIza[-_A-Za-z0-9]{10,}/g;

/**
 * The readable part of a provider's error body: the message of a JSON error when there is one, else the text, without
 * anything that looks like a key, at most 300 characters.
 */
export function providerMessage(body: string): string {
  let text = body.trim();
  try {
    const json = JSON.parse(text) as unknown;
    // Gemini wraps its error in an array
    const parsed = (Array.isArray(json) ? json[0] : json) as { error?: { message?: unknown } | string; message?: unknown };
    const message = typeof parsed?.error === "string" ? parsed.error : (parsed?.error?.message ?? parsed?.message);
    if (typeof message === "string" && message.trim()) text = message.trim();
  } catch {
    // Not JSON: the text as it is
  }
  return text.replace(KEY_LIKE, "[clé masquée]").slice(0, 300);
}

/** The failure of an HTTP call, from its status and the provider's error body. */
export function failureFromStatus(status: number, body: string): AiProviderError {
  const text = providerMessage(body);
  // The raw body too: the error code ("insufficient_quota") is often outside the message
  const raw = `${body.slice(0, 600)} ${text}`;
  if (status === 401 || status === 403) return new AiProviderError("auth", text, status);
  // Gemini answers a wrong key with a 400 ("API key not valid. Please pass a valid API key.")
  if (status === 400 && /api[ _-]?key|authenticat|unauthori[sz]ed/i.test(text)) return new AiProviderError("auth", text, status);
  if (status === 402) return new AiProviderError("quota", text, status);
  // A 429 is a passing limit, unless the account has no credit left (OpenAI sends both as 429, with that code)
  if (status === 429) return new AiProviderError(/insufficient_quota|credit/i.test(raw) ? "quota" : "rate_limit", text, status);
  if (status === 400 && /credit balance|insufficient_quota|insufficient balance/i.test(raw))
    return new AiProviderError("quota", text, status);
  if (status === 404 || (status === 400 && /model/i.test(text) && /not|invalid|unknown|exist/i.test(text))) {
    return new AiProviderError("model", text, status);
  }
  if (status === 400 || status === 413 || status === 422) return new AiProviderError("bad_request", text, status);
  return new AiProviderError("unavailable", text, status);
}

/**
 * When every key failed, the failure the member is told about: a passing one (busy, down) rather than a key refused
 * or out of credit elsewhere in the list, so that the member is told to try again rather than that the AI is off.
 */
const FAILURE_RANK: AiFailureReason[] = ["rate_limit", "unavailable", "bad_output", "bad_request", "quota", "model", "auth"];
export function mostUsefulFailure(errors: AiProviderError[]): AiProviderError | null {
  if (errors.length === 0) return null;
  return [...errors].sort((a, b) => FAILURE_RANK.indexOf(a.reason) - FAILURE_RANK.indexOf(b.reason))[0];
}

/** A short explanation for the admin (test button, list of keys), in French like the rest of the admin. */
export function describeFailure(error: AiProviderError): string {
  const status = error.status ? ` (${error.status})` : "";
  const detail = error.message ? ` Détail : ${error.message.slice(0, 160)}` : "";
  switch (error.reason) {
    case "auth":
      return `Clé refusée${status}. Vérifiez qu'elle est complète et active.${detail}`;
    case "quota":
      return `Plus de crédit sur ce compte${status}.${detail}`;
    case "rate_limit":
      return `Trop de requêtes en ce moment${status}. Réessayez dans une minute.${detail}`;
    case "model":
      return `Modèle introuvable pour cette clé${status}. Vérifiez son nom.${detail}`;
    case "bad_request":
      return `Requête refusée par le fournisseur${status}.${detail}`;
    case "refused":
      return `Le modèle a refusé de répondre.${detail}`;
    case "bad_output":
      return `Réponse inutilisable.${detail}`;
    case "aborted":
      return "Requête interrompue.";
    default:
      return `Fournisseur injoignable ou surchargé${status}.${detail}`;
  }
}
