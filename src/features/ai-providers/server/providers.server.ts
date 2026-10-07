import { PROVIDER_INFO, isProviderKind } from "../model/provider-kinds";
import { AiProviderError, describeFailure, shouldTryNextProvider } from "../model/ai-provider-error";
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

export interface ResolvedProvider {
  /** Row of ai_provider_keys, null for the Vercel key */
  id: string | null;
  kind: ProviderKind;
  label: string;
  model: string;
  apiKey: string;
  vision: boolean;
}

let cache: { at: number; providers: ResolvedProvider[] } | null = null;

/** After a change in the admin: the next call reads the list again. */
export function clearProviderCache(): void {
  cache = null;
}

function envProvider(): ResolvedProvider | null {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  return { id: null, kind: "anthropic", label: "Clé Vercel (ANTHROPIC_API_KEY)", model: ENV_ANTHROPIC_MODEL, apiKey, vision: true };
}

export async function loadProviders(now = Date.now()): Promise<ResolvedProvider[]> {
  if (cache && now - cache.at < CACHE_MS) return cache.providers;
  const providers: ResolvedProvider[] = [];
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
    // The table does not exist yet (deployed before the migration) or the database is down: the Vercel key still works
    console.error("[ai] admin keys not read", error instanceof Error ? error.message : error);
  }
  const fallback = envProvider();
  if (fallback && !providers.some((provider) => provider.apiKey === fallback.apiKey)) providers.push(fallback);
  cache = { at: now, providers };
  return providers;
}

export async function hasAiProvider(need: { vision?: boolean } = {}): Promise<boolean> {
  return (await loadProviders()).some((provider) => !need.vision || provider.vision);
}

/** A failure of a key in production is shown next to it in the admin (a key out of credit is then visible there). */
function reportFailure(provider: ResolvedProvider, error: AiProviderError): void {
  if (error.reason === "aborted") return;
  console.warn(
    `[ai] ${provider.kind}/${provider.model} failed (${error.reason}${error.status ? ` ${error.status}` : ""}): ${error.message.slice(0, 200)}`,
  );
  if (!provider.id || !["auth", "quota", "model"].includes(error.reason)) return;
  prisma.aiProviderKey
    .update({
      where: { id: provider.id },
      data: { lastTestAt: new Date(), lastTestOk: false, lastTestMessage: `En production : ${describeFailure(error)}` },
    })
    .catch(() => undefined);
}

/**
 * Runs `call` with the first key that can do it, then with the next ones while the failure is one another key can
 * solve. `canRetry` lets the caller stop the fallback (an answer already partly shown to the member). Throws the last
 * AiProviderError ("auth" when no key is set at all).
 */
export async function withProviders<T>(
  need: { vision?: boolean },
  call: (provider: ResolvedProvider) => Promise<T>,
  { canRetry = () => true, providers }: { canRetry?: () => boolean; providers?: ResolvedProvider[] } = {},
): Promise<T> {
  const usable = (providers ?? (await loadProviders())).filter((provider) => !need.vision || provider.vision);
  if (usable.length === 0) throw new AiProviderError("auth", need.vision ? "No AI key that reads photos" : "No AI key configured");
  let lastError: AiProviderError | null = null;
  for (const provider of usable) {
    try {
      return await call(provider);
    } catch (failure) {
      const error = failure instanceof AiProviderError ? failure : anthropicFailure(failure);
      reportFailure(provider, error);
      if (!shouldTryNextProvider(error) || !canRetry()) throw error;
      lastError = error;
    }
  }
  throw lastError ?? new AiProviderError("unavailable", "No AI key answered");
}
