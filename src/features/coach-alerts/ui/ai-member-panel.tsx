import Link from "next/link";
import { Bot } from "lucide-react";

import { prisma } from "@/shared/lib/prisma";
import { SIGNAL_KIND_LABELS_FR } from "@/features/ai-coach/server/signals.server";
import { parseInjuries } from "@/features/ai-coach/model/signals";
import { usageDay } from "@/features/ai-coach/model/quota";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });
const MOTIVATION_FR: Record<string, string> = { high: "haute", ok: "correcte", low: "basse" };

/** Admin page of a member: what the AI coach knows about them, their use of it and their latest alerts. */
export async function AiMemberPanel({ userId }: { userId: string }) {
  const [context, conversations, today, total, signals] = await Promise.all([
    prisma.aiMemberContext.findUnique({ where: { userId } }),
    prisma.aiConversation.count({ where: { userId } }),
    prisma.aiUsageDay.findUnique({ where: { userId_day: { userId, day: usageDay(new Date()) } }, select: { messages: true } }),
    prisma.aiUsageDay.aggregate({ where: { userId }, _sum: { messages: true, inputTokens: true, outputTokens: true } }),
    prisma.aiSignal.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: { id: true, kind: true, severity: true, status: true, summary: true, updatedAt: true },
    }),
  ]);
  const injuries = parseInjuries(context?.injuries);
  const messages = total._sum.messages ?? 0;
  // Prices of Claude Haiku 4.5, the default model ($1 in, $5 out per million tokens): an order of magnitude, not an invoice
  const cost = ((total._sum.inputTokens ?? 0) * 1 + (total._sum.outputTokens ?? 0) * 5) / 1_000_000;

  return (
    <section className="rounded-3xl border border-base-300 bg-base-100 p-4 sm:p-5">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-black">
        <Bot aria-hidden className="h-5 w-5 text-amber-500" />
        Coach IA
      </h2>
      {!context?.consentAt && conversations === 0 ? (
        <p className="text-sm text-base-content/70">N&apos;a pas encore utilisé le coach IA.</p>
      ) : (
        <div className="space-y-3 text-sm">
          <p className="text-base-content/70">
            {context?.consentAt ? `Conditions acceptées le ${dateFormat.format(context.consentAt)}` : "Conditions pas encore acceptées"} · {conversations}{" "}
            conversation{conversations > 1 ? "s" : ""} · {messages} message{messages > 1 ? "s" : ""} ({today?.messages ?? 0} aujourd&apos;hui) · coût
            estimé {cost.toFixed(3)} $
          </p>
          <div>
            <p className="font-semibold">Ce que le coach retient</p>
            <p className="text-base-content/80">{context?.summary || "—"}</p>
          </div>
          <p>
            <span className="font-semibold">Motivation : </span>
            {context?.motivation ? MOTIVATION_FR[context.motivation] ?? context.motivation : "—"}
          </p>
          <div>
            <p className="font-semibold">Blessures et douleurs</p>
            {injuries.length ? (
              <ul className="list-inside list-disc text-base-content/80">
                {injuries.map((injury) => (
                  <li key={`${injury.area}-${injury.since}`}>
                    {injury.area} ({injury.status === "active" ? "en cours" : "en récupération"}
                    {injury.since ? `, depuis ${injury.since}` : ""}){injury.note ? ` : ${injury.note}` : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-base-content/80">Aucune signalée</p>
            )}
          </div>
          {signals.length > 0 && (
            <div>
              <p className="font-semibold">Dernières alertes</p>
              <ul className="mt-1 space-y-1">
                {signals.map((signal) => (
                  <li className="text-base-content/80" key={signal.id}>
                    <span className={signal.severity === "urgent" ? "font-bold text-red-600" : "font-semibold"}>{SIGNAL_KIND_LABELS_FR[signal.kind]}</span> ·{" "}
                    {dateFormat.format(signal.updatedAt)} · {signal.status === "open" ? "à traiter" : signal.status === "acknowledged" ? "vue" : "résolue"} —{" "}
                    {signal.summary}
                  </li>
                ))}
              </ul>
              <Link className="mt-1 inline-block text-sm font-semibold text-amber-700 hover:underline dark:text-amber-300" href="/admin/ai-signals?status=all">
                Toutes les alertes IA
              </Link>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
