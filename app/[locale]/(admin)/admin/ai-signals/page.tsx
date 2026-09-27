import { redirect } from "next/navigation";
import Link from "next/link";
import { getI18n } from "locales/server";
import { UserRole } from "@prisma/client";

import { cn } from "@/shared/lib/utils";
import { PushToggle } from "@/features/push/ui/push-toggle";
import { SignalList } from "@/features/coach-alerts/ui/signal-list";
import { SignalFilters } from "@/features/coach-alerts/ui/signal-filters";
import { countSignalsForAdmin, listSignalsForAdmin, parseSignalFilter, parseSignalKind } from "@/features/coach-alerts/server/list-signals";
import { AI_SIGNAL_KINDS } from "@/features/ai-coach/model/signals";
import { serverRequiredUser } from "@/entities/user/model/get-server-session-user";

interface AdminSignalsPageProps {
  searchParams: Promise<{ status?: string; kind?: string }>;
}

function href(status: string, kind: string | null) {
  const params = new URLSearchParams();
  if (status !== "open") params.set("status", status);
  if (kind) params.set("kind", kind);
  const query = params.toString();
  return `/admin/ai-signals${query ? `?${query}` : ""}`;
}

/** Every alert of the AI coach, app bugs and distress included (those are for the SahaFit team only). */
export default async function AdminSignalsPage({ searchParams }: AdminSignalsPageProps) {
  const admin = await serverRequiredUser();
  if (admin.role !== UserRole.admin) redirect("/");

  const params = await searchParams;
  const filter = parseSignalFilter(params.status);
  const kind = parseSignalKind(params.kind);
  const [t, items, counts] = await Promise.all([getI18n(), listSignalsForAdmin(filter, kind), countSignalsForAdmin()]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{t("coach_alerts.admin_title")}</h1>
        <p className="text-sm text-base-content/70">
          {t("coach_alerts.admin_subtitle")} · {counts.open} {t("coach_alerts.filter_open").toLowerCase()}
          {counts.urgent > 0 && (
            <span className="ms-1 rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
              {counts.urgent} {t("coach_alerts.severity_urgent").toLowerCase()}
            </span>
          )}
        </p>
      </div>
      <PushToggle />
      <SignalFilters current={filter} hrefFor={(status) => href(status, kind)} />
      <nav aria-label="Types" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {[null, ...AI_SIGNAL_KINDS].map((value) => (
          <Link
            aria-current={value === kind ? "page" : undefined}
            className={cn(
              "inline-flex flex-none items-center rounded-full border px-3 py-1 text-xs font-semibold",
              value === kind ? "border-slate-800 bg-slate-800 text-white dark:border-white dark:bg-white dark:text-slate-900" : "border-base-300 text-base-content/70",
            )}
            href={href(filter, value)}
            key={value ?? "all"}
          >
            {value ? t(`coach_alerts.kind_${value}`) : t("coach_alerts.filter_all")}
          </Link>
        ))}
      </nav>
      <SignalList items={items} viewer="admin" />
    </div>
  );
}
