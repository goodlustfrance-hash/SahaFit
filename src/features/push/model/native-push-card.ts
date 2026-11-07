import type { NativePlatform } from "@/shared/lib/native/store-app";

/**
 * The card "Notifications on this device" in the store app, decided from what its check found (ui/push-toggle.tsx
 * gathers it). The iPhone app shows nothing unless its notifications work: an unfinished feature would break App Store
 * guideline 2.1. The Android app, installed from saha-fit.com, never shows nothing: when its notifications cannot work
 * the card says why, with a short technical code, so that a member's screenshot tells support which step failed. The
 * Galaxy Store build does the same, except for a build without push ("app"), whose card would send it to
 * saha-fit.com/android for another APK (Samsung rules 1.1.8 and 3.2.2): it shows nothing then.
 */

export type NativePushState = "off" | "on" | "denied";

/**
 * "app": built without its Firebase config (no "SahaFitPush/fcm"); "network": /api/push/config not reached (fetch
 * rejected) or not in time; "server": it answered an HTTP error or native false; "plugin": checkPermissions() failed;
 * "timeout": the plugin did not answer in time.
 */
export type NativePushUnavailableReason = "app" | "network" | "server" | "plugin" | "timeout";

export type NativePushProblem = { state: "unavailable"; reason: NativePushUnavailableReason; code: string | null };

export type NativePushCard = { state: NativePushState } | { state: "hidden" } | NativePushProblem;

/** What an asynchronous step gave: its value, its error, or nothing in time. */
export type Outcome<T> = { value: T } | { error: unknown } | "timeout";

export interface NativePushFacts {
  /** nativePlatform(): null outside the Android and iPhone apps (the website has its own Web Push card). */
  platform: NativePlatform | null;
  /** The app build has its Firebase config: "SahaFitPush/fcm" in its user agent (hasNativePush). */
  appHasPush: boolean;
  /**
   * The Android app installed from the Galaxy Store ("SahaFitStore/galaxy", isGalaxyStoreBuild): updated by its store
   * only, so never sent to saha-fit.com/android. Left out: the site's APK or the iPhone app.
   */
  galaxyStore?: boolean;
  /** /api/push/config: its native flag. Left out when not asked (an app without push). */
  server?: Outcome<boolean>;
  /** checkPermissions() read as the card's state. Left out when not asked (an earlier step failed). */
  permission?: Outcome<NativePushState>;
}

/**
 * Each step of the app's check (the server, then the plugin): past it, the card says "timeout" instead of staying
 * empty. One budget per step, so that a slow network is never read as a plugin that does not answer.
 */
export const NATIVE_PUSH_CHECK_TIMEOUT_MS = 10_000;

export const TIMEOUT_CODE = "timeout";
const CODE_MAX = 80;

export const outcomeValue = <T>(outcome: Outcome<T> | undefined): T | undefined =>
  outcome && outcome !== "timeout" && "value" in outcome ? outcome.value : undefined;

/**
 * fetch() rejected: the request never reached SahaFit (offline, DNS, TLS…). A connection problem, kept apart from an
 * HTTP error that the server answered. `original`: the WebView's own error, which the card shows as its code.
 */
export class ConnectionError extends Error {
  constructor(readonly original: unknown) {
    super("connection");
    this.name = "ConnectionError";
  }
}

/**
 * The step within ms: a plugin or a network that never answers ends as "timeout", never as a check left pending. A
 * check given up (`signal`: the card closed) ends at once with the abort's reason, its timer cleared.
 */
export function within<T>(work: Promise<T>, ms: number, signal?: AbortSignal): Promise<Outcome<T>> {
  return new Promise((resolve) => {
    const settle = (outcome: Outcome<T>) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      resolve(outcome);
    };
    const abort = () => settle({ error: signal?.reason });
    const timer = setTimeout(() => settle(TIMEOUT_CODE), ms);
    if (signal?.aborted) return abort();
    signal?.addEventListener("abort", abort, { once: true });
    work.then(
      (value) => settle({ value }),
      (error: unknown) => settle({ error }),
    );
  });
}

/** The first step that failed, in the order of the check, or the state read from the phone. */
function firstProblem({ appHasPush, server, permission }: NativePushFacts): Omit<NativePushProblem, "state"> | NativePushState {
  if (!appHasPush) return { reason: "app", code: null };
  // /api/push/config answers at once: nothing within 10 s is the connection (a weak signal), not the server
  if (!server || server === "timeout") return { reason: "network", code: TIMEOUT_CODE };
  if ("error" in server) {
    const { error } = server;
    return error instanceof ConnectionError ? { reason: "network", code: shortErrorCode(error.original) } : { reason: "server", code: shortErrorCode(error) };
  }
  // FIREBASE_SERVICE_ACCOUNT missing (or unreadable) on the server
  if (!server.value) return { reason: "server", code: "native false" };
  if (!permission || permission === "timeout") return { reason: "timeout", code: TIMEOUT_CODE };
  if ("error" in permission) return { reason: "plugin", code: shortErrorCode(permission.error) };
  return permission.value;
}

export function nativePushCard(facts: NativePushFacts): NativePushCard {
  if (!facts.platform) return { state: "hidden" };
  const found = firstProblem(facts);
  if (typeof found === "string") return { state: found };
  // The iPhone app shows nothing rather than a feature that does not work (App Store guideline 2.1)
  if (facts.platform !== "android") return { state: "hidden" };
  // "Update it from saha-fit.com/android" has no place in the Galaxy Store build (Samsung rules 1.1.8 and 3.2.2); its
  // build cannot be made without its Firebase config (capacitor.config.ts), so this is only a safety net
  if (found.reason === "app" && facts.galaxyStore) return { state: "hidden" };
  return { state: "unavailable", ...found };
}

function errorText(error: unknown): string {
  if (typeof error === "string") return error;
  if (!error || typeof error !== "object") return "";
  // Capacitor rejects with { code, message } ("UNIMPLEMENTED"), the registration listener with { error }
  const { code, message, error: inner } = error as { code?: unknown; message?: unknown; error?: unknown };
  const text = typeof message === "string" && message ? message : typeof inner === "string" ? inner : "";
  const name =
    typeof code === "string" || typeof code === "number" ? String(code) : error instanceof Error && error.name !== "Error" ? error.name : "";
  return name && text && !text.includes(name) ? `${name}: ${text}` : text || name;
}

const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return "[url]";
  }
};

/**
 * The short technical line of the card ("Code : …"): the error's code and message without what could be private (a
 * link keeps only its host; e-mail addresses, "key=…" values and token-like strings go), at most 80 characters.
 */
export function shortErrorCode(error: unknown): string {
  const clean = errorText(error)
    .replace(/\bhttps?:\/\/\S+/gi, hostOf)
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]")
    .replace(/\b(api[_-]?key|key|token|secret|password|authorization)\s*[:=]\s*(?:bearer\s+)?\S+/gi, "$1=…")
    .replace(/\bbearer\s+\S+/gi, "Bearer …")
    // An FCM token, an API key, a JWT part: long, with letters and digits (an error code or a class name has no digit)
    .replace(/[\w\-+/=:]{24,}/g, (word) => (/\d/.test(word) && /[a-z]/i.test(word) ? "…" : word))
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "unknown";
  return clean.length > CODE_MAX ? `${clean.slice(0, CODE_MAX - 1)}…` : clean;
}
