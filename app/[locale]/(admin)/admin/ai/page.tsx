import type { AiProviderRow } from "@/features/ai-providers/ui/admin-ai-providers";

import { prisma } from "@/shared/lib/prisma";
import { AdminAiProviders } from "@/features/ai-providers/ui/admin-ai-providers";

export const dynamic = "force-dynamic";

/** Admin → Fournisseurs IA: the AI keys of the Coach IA and the Chef IA, in the order they are tried. */
export default async function AdminAiPage() {
  let rows: AiProviderRow[] = [];
  let tableMissing = false;
  try {
    const keys = await prisma.aiProviderKey.findMany({
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
      // Never the key itself: only its last characters
      select: {
        id: true,
        kind: true,
        label: true,
        model: true,
        apiKeyHint: true,
        enabled: true,
        vision: true,
        lastTestAt: true,
        lastTestOk: true,
        lastTestMessage: true,
      },
    });
    rows = keys.map((key) => ({ ...key, lastTestAt: key.lastTestAt?.toISOString() ?? null }));
  } catch {
    // Deployed before `node scripts/migrate-neon.mjs`
    tableMissing = true;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Fournisseurs IA</h1>
        <p className="text-muted-foreground">
          Les clés utilisées par le Coach IA et le Chef IA. L&apos;application essaie la première clé active, puis passe automatiquement à
          la suivante si elle est refusée, à court de crédit ou en panne.
        </p>
      </div>
      {tableMissing ? (
        <p
          className="rounded-2xl border border-amber-400/60 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100"
          role="alert"
        >
          La table des clés n&apos;existe pas encore : lancez <code>node scripts/migrate-neon.mjs</code> dans le dossier du projet, puis
          rechargez cette page. En attendant, la clé Vercel ANTHROPIC_API_KEY reste utilisée.
        </p>
      ) : (
        <AdminAiProviders envKeySet={Boolean(process.env.ANTHROPIC_API_KEY)} rows={rows} />
      )}
    </div>
  );
}
