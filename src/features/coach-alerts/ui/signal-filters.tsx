import Link from "next/link";
import { getI18n } from "locales/server";

import { SIGNAL_FILTERS, type SignalFilter } from "../server/list-signals";

import { cn } from "@/shared/lib/utils";

const FILTER_KEYS = {
  open: "coach_alerts.filter_open",
  acknowledged: "coach_alerts.filter_acknowledged",
  resolved: "coach_alerts.filter_resolved",
  all: "coach_alerts.filter_all",
} as const;

/** Status chips of an alerts page; `hrefFor` keeps the page's other parameters. */
export async function SignalFilters({ current, hrefFor }: { current: SignalFilter; hrefFor: (filter: SignalFilter) => string }) {
  const t = await getI18n();
  return (
    <nav aria-label="Filtres" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {SIGNAL_FILTERS.map((filter) => (
        <Link
          aria-current={filter === current ? "page" : undefined}
          className={cn(
            "inline-flex flex-none items-center rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors",
            filter === current ? "border-amber-500 bg-amber-500 text-amber-950" : "border-base-300 bg-base-100 text-base-content/80 hover:border-amber-400",
          )}
          href={hrefFor(filter)}
          key={filter}
        >
          {t(FILTER_KEYS[filter])}
        </Link>
      ))}
    </nav>
  );
}
