"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { UserRole } from "@prisma/client";

import { testProvider } from "../server/test-provider.server";
import { clearProviderCache, ENV_ANTHROPIC_MODEL } from "../server/providers.server";
import { encryptApiKey, decryptApiKey } from "../server/key-crypto.server";
import { PROVIDER_KINDS, keyHint } from "../model/provider-kinds";

import type { ProviderTestResult } from "../server/test-provider.server";

import { prisma } from "@/shared/lib/prisma";
import { ActionError, authenticatedActionClient } from "@/shared/api/safe-actions";

/**
 * Admin → Fournisseurs IA: add, test, order, turn on or off and remove the AI keys. A key is written once and never
 * sent back to the browser (only its last 4 characters).
 */

const adminActionClient = authenticatedActionClient.use(async ({ next, ctx }) => {
  if (ctx.user.role !== UserRole.admin) throw new ActionError("Réservé aux administrateurs.");
  return next({ ctx });
});

const PAGE = "/[locale]/admin/ai";
const refresh = () => {
  clearProviderCache();
  revalidatePath(PAGE, "page");
};

const apiKeySchema = z
  .string()
  .trim()
  .min(8, "Clé trop courte.")
  .max(500)
  .refine((key) => !/\s/.test(key), "La clé ne doit pas contenir d'espace.");
const modelSchema = z
  .string()
  .trim()
  .min(1, "Indiquez le modèle.")
  .max(120)
  .regex(/^[\w.:/@+-]+$/, "Nom de modèle invalide.");

const draftSchema = z.object({
  kind: z.enum(PROVIDER_KINDS),
  model: modelSchema,
  apiKey: apiKeySchema,
  vision: z.boolean(),
});

/** "Tester la clé" in the form, before saving it: nothing is stored. */
export const testAiProviderDraftAction = adminActionClient
  .schema(draftSchema)
  .action(async ({ parsedInput }): Promise<ProviderTestResult> => testProvider(parsedInput));

const saveSchema = z.object({
  id: z.string().optional(),
  kind: z.enum(PROVIDER_KINDS),
  label: z.string().trim().max(60).optional(),
  model: modelSchema,
  /** Required for a new key; empty when an existing one keeps its key */
  apiKey: z.union([apiKeySchema, z.literal("")]).optional(),
  vision: z.boolean(),
  enabled: z.boolean(),
});

const UNREADABLE = "Clé illisible (le secret de chiffrement a changé) : saisissez-la à nouveau.";

/** The same key already saved (compared in clear: each stored copy is encrypted differently). */
async function alreadySaved(kind: string, apiKey: string, exceptId?: string): Promise<boolean> {
  const sameEnd = await prisma.aiProviderKey.findMany({
    where: { kind, apiKeyHint: keyHint(apiKey), ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { apiKeyCipher: true },
  });
  return sameEnd.some((row) => {
    try {
      return decryptApiKey(row.apiKeyCipher) === apiKey;
    } catch {
      return false;
    }
  });
}

/**
 * Tests the key, then saves it with the result, so that the list shows straight away whether it works. The test comes
 * first: if the connection drops while the model answers, nothing was written, and saving again creates no duplicate.
 */
export const saveAiProviderAction = adminActionClient.schema(saveSchema).action(async ({ parsedInput }) => {
  const { id, kind, model, vision, enabled } = parsedInput;
  const newKey = parsedInput.apiKey || null;
  const label = parsedInput.label || null;

  let apiKey: string;
  if (id) {
    const existing = await prisma.aiProviderKey.findUnique({ where: { id }, select: { kind: true, apiKeyCipher: true } });
    if (!existing) throw new ActionError("Cette clé n'existe plus.");
    if (existing.kind !== kind && !newKey) throw new ActionError("Nouveau fournisseur : saisissez sa clé.");
    if (newKey) {
      apiKey = newKey;
    } else {
      try {
        apiKey = decryptApiKey(existing.apiKeyCipher);
      } catch {
        throw new ActionError(UNREADABLE);
      }
    }
  } else {
    if (!newKey) throw new ActionError("Saisissez la clé.");
    apiKey = newKey;
  }
  if (newKey && (await alreadySaved(kind, newKey, id))) throw new ActionError("Cette clé est déjà dans la liste.");

  const result = await testProvider({ kind, model, vision, apiKey });
  // Checked again: the same key may have been saved during the test (a second click after a dropped connection)
  if (newKey && (await alreadySaved(kind, newKey, id))) throw new ActionError("Cette clé est déjà dans la liste.");
  const tested = { lastTestAt: new Date(), lastTestOk: result.ok, lastTestMessage: result.message };
  const keyFields = newKey ? { apiKeyCipher: encryptApiKey(newKey), apiKeyHint: keyHint(newKey) } : {};
  if (id) {
    await prisma.aiProviderKey.update({ where: { id }, data: { kind, label, model, vision, enabled, ...keyFields, ...tested } });
  } else {
    const last = await prisma.aiProviderKey.aggregate({ _max: { priority: true } });
    await prisma.aiProviderKey.create({
      data: {
        kind,
        label,
        model,
        vision,
        enabled,
        apiKeyCipher: encryptApiKey(apiKey),
        apiKeyHint: keyHint(apiKey),
        priority: (last._max.priority ?? -1) + 1,
        ...tested,
      },
    });
  }
  refresh();
  return result;
});

/** "Tester" on a saved key: the result is kept next to it. */
export const testAiProviderAction = adminActionClient.schema(z.object({ id: z.string() })).action(async ({ parsedInput }) => {
  const row = await prisma.aiProviderKey.findUnique({ where: { id: parsedInput.id } });
  if (!row) throw new ActionError("Cette clé n'existe plus.");
  let apiKey: string;
  try {
    apiKey = decryptApiKey(row.apiKeyCipher);
  } catch {
    throw new ActionError(UNREADABLE);
  }
  const result = await testProvider({ kind: row.kind as (typeof PROVIDER_KINDS)[number], model: row.model, vision: row.vision, apiKey });
  await prisma.aiProviderKey.update({
    where: { id: row.id },
    data: { lastTestAt: new Date(), lastTestOk: result.ok, lastTestMessage: result.message },
  });
  refresh();
  return result;
});

/** The key of the Vercel variable ANTHROPIC_API_KEY, the last resort. */
export const testEnvProviderAction = adminActionClient.action(async (): Promise<ProviderTestResult> => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { ok: false, message: "La variable ANTHROPIC_API_KEY n'est pas définie sur Vercel.", latencyMs: 0 };
  return testProvider({ kind: "anthropic", model: ENV_ANTHROPIC_MODEL, vision: true, apiKey });
});

export const setAiProviderEnabledAction = adminActionClient
  .schema(z.object({ id: z.string(), enabled: z.boolean() }))
  .action(async ({ parsedInput }) => {
    await prisma.aiProviderKey.update({ where: { id: parsedInput.id }, data: { enabled: parsedInput.enabled } });
    refresh();
    return { ok: true };
  });

/** Up or down one place in the order the keys are tried. */
export const moveAiProviderAction = adminActionClient
  .schema(z.object({ id: z.string(), direction: z.enum(["up", "down"]) }))
  .action(async ({ parsedInput }) => {
    const rows = await prisma.aiProviderKey.findMany({ orderBy: [{ priority: "asc" }, { createdAt: "asc" }], select: { id: true } });
    const ids = rows.map((row) => row.id);
    const from = ids.indexOf(parsedInput.id);
    const to = parsedInput.direction === "up" ? from - 1 : from + 1;
    if (from === -1 || to < 0 || to >= ids.length) return { ok: true };
    [ids[from], ids[to]] = [ids[to], ids[from]];
    await prisma.$transaction(ids.map((id, priority) => prisma.aiProviderKey.update({ where: { id }, data: { priority } })));
    refresh();
    return { ok: true };
  });

export const deleteAiProviderAction = adminActionClient.schema(z.object({ id: z.string() })).action(async ({ parsedInput }) => {
  await prisma.aiProviderKey.deleteMany({ where: { id: parsedInput.id } });
  refresh();
  return { ok: true };
});
