/** What the Stripe key needs, as the "restricted key" form of the Stripe dashboard names it (all on "Write"). */
export const STRIPE_KEY_PERMISSIONS = [
  "Customers",
  "Products",
  "Prices",
  "Coupons",
  "Promotion codes",
  "Checkout Sessions",
  "Subscriptions",
  "Customer portal",
];

/** Stripe does not know this object (never created with this key, or deleted). */
export const isStripeMissing = (error: unknown) => {
  const { code, statusCode } = (error ?? {}) as { code?: unknown; statusCode?: unknown };
  return code === "resource_missing" || statusCode === 404;
};

const KEY_VALUE = /\b(?:sk|rk|pk)_(?:test|live)_[A-Za-z0-9*.]+/g;

/**
 * A Stripe failure told to the admin in French, instead of the generic "An unexpected error occurred." that hides the
 * reason. Null when the error does not come from Stripe. Key values are masked; the request id finds the call in the
 * Stripe logs.
 */
export function describeStripeError(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const { type, message, statusCode, requestId } = error as Record<"type" | "message" | "statusCode" | "requestId", unknown>;
  if (typeof type !== "string" || !type.startsWith("Stripe")) return null;
  const text = (typeof message === "string" ? message : "").replace(KEY_VALUE, "(clé masquée)");
  const reference = typeof requestId === "string" ? ` (requête ${requestId})` : "";

  if (statusCode === 401 || type === "StripeAuthenticationError") {
    return `Stripe refuse la clé STRIPE_SECRET_KEY : elle est révoquée ou mal copiée. Recopie-la dans Vercel puis redéploie.${reference}`;
  }
  if (statusCode === 403 || type === "StripePermissionError") {
    // "Enabling Products Write ('product_write') permissions on this key would allow this request to continue."
    const permission = /'([a-z_]+_(?:write|read))'/.exec(text)?.[1];
    return (
      `La clé Stripe n'a pas le droit nécessaire${permission ? ` (${permission})` : ""}. Dans Stripe → Clés API, modifie la clé ` +
      `restreinte et mets « Écriture » sur : ${STRIPE_KEY_PERMISSIONS.join(", ")}.${reference}`
    );
  }
  return `Stripe : ${text || type}${reference}`;
}
