import { redirect } from "next/navigation";
import { Prisma, UserRole } from "@prisma/client";

import type { AiProviderRow } from "@/features/ai-providers/ui/admin-ai-providers";

import { prisma } from "@/shared/lib/prisma";
import { AdminAiProviders } from "@/features/ai-providers/ui/admin-ai-providers";
import { serverRequiredUser } from "@/entities/user/model/get-server-session-user";

export const dynamic = "force-dynamic";
/** The "Tester" button asks the model up to two questions of 25 s each (actions of this page run within this limit) */
export const maxDuration = 60;

/** Admin → Fournisseurs IA: the AI keys of the Coach IA and the Chef IA, in the order they are tried. */
export default async function AdminAiPage() {
  // The layout checks it too, but a page must not count on its layout to protect what it reads
  const admin = await serverRequiredUser();
  if (admin.role !== UserRole.admin) redirect("/");

  const envKeySet = Boolean(process.env.ANTHROPIC_API_KEY);
  let rows: AiProviderRow[] = [];
  let problem: "table_missing" | "database" | null = null;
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
  } catch (error) {
    // P2021: deployed before `node scripts/migrate-neon.mjs`
    problem = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021" ? "table_missing" : "database";
    if (problem === "database") console.error("[admin/ai] keys not read", error instanceof Error ? error.message : error);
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
      {problem ? (
        <p
          className="rounded-2xl border border-amber-400/60 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100"
          role="alert"
        >
          {problem === "table_missing" ? (
            <>
              La table des clés n&apos;existe pas encore : lancez <code>node scripts/migrate-neon.mjs</code> dans le dossier du projet, puis
              rechargez cette page.
            </>
          ) : (
            "La base de données n'a pas répondu. Rechargez la page dans un instant."
          )}{" "}
          {envKeySet ? "En attendant, la clé Vercel ANTHROPIC_API_KEY reste utilisée." : null}
        </p>
      ) : (
        <AdminAiProviders envKeySet={envKeySet} rows={rows} />
      )}
    </div>
  );
}
