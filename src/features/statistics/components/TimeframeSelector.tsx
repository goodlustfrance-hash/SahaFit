"use client";

import { useI18n } from "locales/client";

import { cn } from "@/shared/lib/utils";
import { StatisticsTimeframe } from "@/shared/constants/statistics";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface TimeframeSelectorProps {
  selected: StatisticsTimeframe;
  onSelect: (timeframe: StatisticsTimeframe) => void;
  className?: string;
}

const TIMEFRAME_OPTIONS = [
  { value: "4weeks", labelKey: "statistics.timeframes.4weeks" },
  { value: "8weeks", labelKey: "statistics.timeframes.8weeks" },
  { value: "12weeks", labelKey: "statistics.timeframes.12weeks" },
  { value: "1year", labelKey: "statistics.timeframes.1year" },
] as const satisfies ReadonlyArray<{ value: StatisticsTimeframe; labelKey: string }>;

export function TimeframeSelector({ selected, onSelect, className }: TimeframeSelectorProps) {
  const t = useI18n();

  return (
    <Select onValueChange={(value) => onSelect(value as StatisticsTimeframe)} value={selected}>
      <SelectTrigger aria-label={t("statistics.timeframe_selector")} className={cn("w-32", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TIMEFRAME_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {t(option.labelKey)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
