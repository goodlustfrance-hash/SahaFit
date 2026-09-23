"use client";

import { useI18n } from "locales/client";

import { HISTORY_PERIODS, HISTORY_TYPES } from "./history-filter";
import { chipClass, legendClass } from "../styles";

import type { HistoryPeriod, HistoryType } from "./history-filter";

interface HistoryFiltersProps {
  period: HistoryPeriod;
  type: HistoryType;
  onPeriodChange(period: HistoryPeriod): void;
  onTypeChange(type: HistoryType): void;
}

/** Period and type filters as plain toggle buttons (no Tabs component: it forces a left-to-right layout). */
export function HistoryFilters({ period, type, onPeriodChange, onTypeChange }: HistoryFiltersProps) {
  const t = useI18n();
  return (
    <div className="space-y-3">
      <fieldset>
        <legend className={legendClass}>{t("running_history.history.period_label")}</legend>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {HISTORY_PERIODS.map((value) => (
            <button aria-pressed={period === value} className={chipClass(period === value)} key={value} onClick={() => onPeriodChange(value)} type="button">
              {t(`running_history.history.period_${value}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className={legendClass}>{t("running_history.history.type_label")}</legend>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {HISTORY_TYPES.map((value) => (
            <button aria-pressed={type === value} className={chipClass(type === value)} key={value} onClick={() => onTypeChange(value)} type="button">
              {t(`running_history.history.type_${value}`)}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
