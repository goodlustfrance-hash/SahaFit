import { OTHERS_ROW } from "../model/usage-totals";

import type { ReactNode } from "react";
import type { UsageLabelCount } from "../model/usage-totals";
import type { FunnelCount } from "../model/member-funnel";

/** Pieces of the admin's "Parcours des membres" page (server components, French like the rest of the admin). */

const integer = new Intl.NumberFormat("fr-FR");
const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export const formatCount = (count: number) => integer.format(count);
export const formatPercent = (percent: number | null) => (percent === null ? "—" : `${decimal.format(percent)} %`);

/** The row that sums the labels not shown one by one (foldLabels, usage-totals.ts). */
export const OTHERS_ROW_LABEL = "Autres";

export function FunnelSection({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-base-300 bg-base-100 p-4 sm:p-5">
      <h2 className="text-lg font-black">{title}</h2>
      {description && <p className="mt-1 text-sm text-base-content/70">{description}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** One step of the funnel: its count, its share of the cohort and a bar of that share. */
export function FunnelStepRow({ label, value, hint }: { label: string; value: FunnelCount; hint?: string }) {
  const width = Math.max(0, Math.min(100, value.percent ?? 0));
  return (
    <li className="space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums">
          <strong>{formatCount(value.count)}</strong>
          <span className="ms-2 text-sm text-base-content/70">{formatPercent(value.percent)}</span>
        </span>
      </div>
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-base-200 dark:bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 rtl:bg-gradient-to-l" style={{ width: `${width}%` }} />
      </div>
      {hint && <p className="text-xs text-base-content/60">{hint}</p>}
    </li>
  );
}

/** A counter of the website by label (source, method, feature), the largest first, then the "Autres" row if any. */
export function CounterList({
  title,
  rows,
  labels = {},
  empty = "Rien sur la période.",
}: {
  title: string;
  rows: readonly UsageLabelCount[];
  labels?: Record<string, string>;
  empty?: string;
}) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <div className="min-w-0 rounded-2xl border border-base-300 p-3">
      <h3 className="flex items-baseline justify-between gap-2 text-sm font-bold">
        <span>{title}</span>
        <span className="tabular-nums text-base-content/70">{formatCount(total)}</span>
      </h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-base-content/60">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-1 text-sm">
          {rows.map((row) => (
            <li className="flex min-w-0 items-baseline justify-between gap-3" key={row.label}>
              <span className="min-w-0 truncate">
                {row.label === OTHERS_ROW ? OTHERS_ROW_LABEL : (labels[row.label] ?? (row.label || "(aucune)"))}
              </span>
              <span className="flex-none tabular-nums">{formatCount(row.count)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
