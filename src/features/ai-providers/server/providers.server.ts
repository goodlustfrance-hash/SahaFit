import { PROVIDER_INFO, isProviderKind } from "../model/provider-kinds";
import { AiProviderError, describeFailure, mostUsefulFailure, shouldTryNextProvider } from "../model/ai-provider-error";
import { decryptApiKey } from "./key-crypto.server";
import { anthropicFailure } from "./anthropic.server";

import type { ProviderKind } from "../model/provider-kinds";

import { prisma } from "@/shared/lib/prisma";

/**
 * The AI keys the app uses, in order: the keys enabled in Admin → Fournisseurs IA by priority, then the key of the
 * Vercel variable ANTHROPIC_API_KEY as the last resort (the app worked with it alone before). A call goes to the
 * first one; when it fails for a reason another key can solve (key refused, no credit, overloaded, model unknown…), the
 * next one is tried.
 */

/** Model of the Vercel key (the one the app used before the admin keys) */
export const ENV_ANTHROPIC_MODEL = "claude-haiku-4-5";
/** The list is read again after this long, so that a key changed in the admin is used everywhere within a minute */
const CACHE_MS = 30_000;
/** After a failed read of the list (database busy), it is read again this soon */
const RETRY_READ_MS = 3_000;
/** A key refused, out of credit or with an unknown model goes to the end of the list for this long */
const COOLDOWN_MS = 2 * 60_000;
/** Its failure is written next to it in the admin at most this often */
const REPORT_EVERY_MS = 5 * 60_000;
/** Below this much time left, the next key is not tried (its answer could not arrive in time) */
const MIN_ATTEMPT_MS = 8_000;
/** Kept for the keys after the one tried, so that a key that hangs does not use the time of the next one */
const NEXT_KEY_RESERVE_MS = 15_000;

/** What a call may use: its own deadline (part of the chain's), and whether it is the last key to try */
export interface ProviderAttempt {
  deadline?: number;
  last: boolean;
}

export interface ResolvedProvider {
  /** Row of ai_provider_keys, null for the Vercel key */
  id: string | null;
  kind: ProviderKind;
  label: string;
  model: string;
  apiKey: string;
  vision: boolean;
}

let cache: { at: number; ttl: number; providers: ResolvedProvider[] } | null = null;
/** Per key id, in this server instance: until when it is put last, and when its failure was last written */
const cooldowns = new Map<string, number>();
const reported = new Map<string, number>();

/** After a change in the admin: the next call reads the list again, and every key gets its place back. */
export function clearProviderCache(): void {
  cache = null;
  cooldowns.clear();
  reported.clear();
}

/** Time left before `deadline` (a Date.now() value), in ms; Infinity without a deadline. */
export const timeLeft = (deadline?: number): number => (deadline === undefined ? Infinity : Math.max(0, deadline - Date.now()));

function envProvider(): ResolvedProvider | null {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  return { id: null, kind: "anthropic", label: "Clé Vercel (ANTHROPIC_API_KEY)", model: ENV_ANTHROPIC_MODEL, apiKey, vision: true };
}

export async function loadProviders(now = Date.now()): Promise<ResolvedProvider[]> {
  if (cache && now - cache.at < cache.ttl) return cache.providers;
  const providers: ResolvedProvider[] = [];
  let readFailed = false;
  try {
    const rows = await prisma.aiProviderKey.findMany({
      where: { enabled: true },
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
      select: { id: true, kind: true, label: true, model: true, apiKeyCipher: true, vision: true },
    });
    for (const row of rows) {
      if (!isProviderKind(row.kind)) continue;
      try {
        providers.push({
          id: row.id,
          kind: row.kind,
          label: row.label || PROVIDER_INFO[row.kind].name,
          model: row.model,
          apiKey: decryptApiKey(row.apiKeyCipher),
          vision: row.vision,
        });
      } catch {
        console.error(`[ai] key ${row.id} (${row.kind}) cannot be decrypted: enter it again in Admin → Fournisseurs IA`);
      }
    }
  } catch (error) {
    // The table does not exist yet (deployed before the migration) or the database is busy: the list read before is
    // kept, else the Vercel key alone, and the list is read again in a few seconds
    console.error("[ai] admin keys not read", error instanceof Error ? error.message : error);
    readFailed = true;
  }
  if (readFailed && cache) {
    cache = { ...cache, at: now, ttl: RETRY_READ_MS };
    return cache.providers;
  }
  const fallback = envProvider();
  if (fallback && !providers.some((provider) => provider.apiKey === fallback.apiKey)) providers.push(fallback);
  cache = { at: now, ttl: readFailed ? RETRY_READ_MS : CACHE_MS, providers };
  return providers;
}

export async function hasAiProvider(need: { vision?: boolean } = {}): Promise<boolean> {
  return (await loadProviders()).some((provider) => !need.vision || provider.vision);
}

/**
 * A key refused, out of credit or with an unknown model: put last for a while (the next requests do not wait for it
 * to fail again), and its failure is shown next to it in the admin, at most every few minutes.
 */
function reportFailure(provider: ResolvedProvider, error: AiProviderError): void {
  if (error.reason === "aborted") return;
  console.warn(
    `[ai] ${provider.kind}/${provider.model} failed (${error.reason}${error.status ? ` ${error.status}` : ""}): ${error.message.slice(0, 200)}`,
  );
  if (!["auth", "quota", "model"].includes(error.reason)) return;
  const id = provider.id ?? "env";
  const now = Date.now();
  cooldowns.set(id, now + COOLDOWN_MS);
  if (!provider.id || now - (reported.get(id) ?? 0) < REPORT_EVERY_MS) return;
  reported.set(id, now);
  prisma.aiProviderKey
    .update({
      where: { id: provider.id },
      data: { lastTestAt: new Date(), lastTestOk: false, lastTestMessage: `En production : ${describeFailure(error)}` },
    })
    .catch(() => undefined);
}

/**
 * Runs `call` with the first key that can do it, then with the next ones while the failure is one another key can
 * solve. `canRetry` lets the caller stop the fallback (an answer already partly shown to the member). `deadline` (a
 * Date.now() value) is when the whole chain must be over, so that the route ends before its time limit: no key is
 * started with less than a few seconds left, a key that is not the last one leaves time for the next, and each call
 * keeps to timeLeft(attempt.deadline). Throws an AiProviderError: "auth" when no key is set at all, else the most
 * useful failure of the keys tried.
 */
export async function withProviders<T>(
  need: { vision?: boolean },
  call: (provider: ResolvedProvider, attempt: ProviderAttempt) => Promise<T>,
  { canRetry = () => true, providers, deadline }: { canRetry?: () => boolean; providers?: ResolvedProvider[]; deadline?: number } = {},
): Promise<T> {
  const usable = (providers ?? (await loadProviders())).filter((provider) => !need.vision || provider.vision);
  if (usable.length === 0) throw new AiProviderError("auth", need.vision ? "No AI key that reads photos" : "No AI key configured");
  const now = Date.now();
  const cooling = (provider: ResolvedProvider) => (cooldowns.get(provider.id ?? "env") ?? 0) > now;
  const ordered = [...usable.filter((provider) => !cooling(provider)), ...usable.filter(cooling)];
  const errors: AiProviderError[] = [];
  for (const [index, provider] of ordered.entries()) {
    if (errors.length > 0 && timeLeft(deadline) < MIN_ATTEMPT_MS) break;
    const last = index === ordered.length - 1;
    const attemptDeadline =
      deadline === undefined || last ? deadline : Math.max(Date.now() + MIN_ATTEMPT_MS, deadline - NEXT_KEY_RESERVE_MS);
    try {
      return await call(provider, { deadline: attemptDeadline, last });
    } catch (failure) {
      const error = failure instanceof AiProviderError ? failure : anthropicFailure(failure);
      reportFailure(provider, error);
      if (!shouldTryNextProvider(error) || !canRetry()) throw error;
      errors.push(error);
    }
  }
  throw mostUsefulFailure(errors) ?? new AiProviderError("unavailable", "No AI key answered");
}
