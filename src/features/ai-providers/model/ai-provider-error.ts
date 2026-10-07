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

/** The failure of an HTTP call, from its status and the provider's error text. */
export function failureFromStatus(status: number, body: string): AiProviderError {
  const text = body.slice(0, 300);
  if (status === 401 || status === 403) return new AiProviderError("auth", text, status);
  if (status === 402 || /insufficient[_ ]quota|credit|balance|billing/i.test(text)) return new AiProviderError("quota", text, status);
  if (status === 429) return new AiProviderError("rate_limit", text, status);
  if (status === 404 || (status === 400 && /model/i.test(text) && /not|invalid|unknown|exist/i.test(text))) {
    return new AiProviderError("model", text, status);
  }
  if (status === 400 || status === 413 || status === 422) return new AiProviderError("bad_request", text, status);
  return new AiProviderError("unavailable", text, status);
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
