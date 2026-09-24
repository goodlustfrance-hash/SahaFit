"use client";

import { Star } from "lucide-react";
import { useI18n } from "locales/client";

import { cn } from "@/shared/lib/utils";

const STARS = [1, 2, 3, 4, 5] as const;

interface RatingStarsProps {
  value: number | null;
  disabled?: boolean;
  onChange(value: number | null): void;
}

/**
 * Optional feeling of the session, 1 to 5 stars (48 px targets). Tapping the current value again clears it, and so does
 * the "Clear" button (visible once rated).
 */
export function RatingStars({ value, disabled, onChange }: RatingStarsProps) {
  const t = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-1">
      <div aria-label={t("hiit.summary.rating_legend")} className="flex items-center" role="group">
        {STARS.map((star) => {
          const filled = value !== null && star <= value;
          return (
            <button
              aria-label={String(t("hiit.summary.rating_star", { count: star }))}
              aria-pressed={value === star}
              className="flex h-12 w-12 items-center justify-center rounded-xl transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-500 disabled:opacity-60"
              disabled={disabled}
              key={star}
              onClick={() => onChange(value === star ? null : star)}
              type="button"
            >
              <Star aria-hidden className={cn("h-8 w-8 transition", filled ? "fill-amber-400 text-amber-400" : "text-slate-300 dark:text-slate-600")} />
            </button>
          );
        })}
      </div>
      {value !== null && (
        <button
          className="min-h-12 rounded-xl px-3 text-sm font-semibold text-slate-500 underline-offset-2 hover:underline disabled:opacity-60 dark:text-slate-400"
          disabled={disabled}
          onClick={() => onChange(null)}
          type="button"
        >
          {t("hiit.summary.rating_clear")}
        </button>
      )}
    </div>
  );
}
