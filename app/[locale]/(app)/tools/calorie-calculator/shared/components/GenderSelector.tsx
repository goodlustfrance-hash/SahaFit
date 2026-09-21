"use client";

import { UserIcon, UsersIcon } from "lucide-react";
import { useI18n } from "locales/client";
import { Gender } from "app/[locale]/(app)/tools/calorie-calculator/calorie-calculator.utils";

interface GenderSelectorProps {
  value: Gender;
  onChange: (gender: Gender) => void;
}

export function GenderSelector({ value, onChange }: GenderSelectorProps) {
  const t = useI18n();

  return (
    <div>
      <label className="text-sm font-bold text-base-content/80 dark:text-base-content/70 uppercase tracking-wider mb-3 block">
        {t("tools.calorie-calculator.gender")}
      </label>
      <div className="grid grid-cols-2 gap-3">
        <button
          className={`group flex items-center justify-center gap-2 sm:gap-3 py-3 sm:py-4 px-3 sm:px-4 rounded-2xl border-2 transition-all duration-300 touch-manipulation ${
            value === "male"
              ? "border-[#f59e0b] bg-gradient-to-br from-[#f59e0b]/20 to-[#f59e0b]/10 text-[#f59e0b] dark:from-[#f59e0b]/15 dark:to-[#f59e0b]/5 scale-[1.02]"
              : "border-base-content/15 dark:border-base-content/10 hover:border-[#f59e0b]/50 bg-base-100 dark:bg-base-200/30 hover:bg-base-200/50 active:bg-base-200/70"
          }`}
          onClick={() => onChange("male")}
        >
          <div
            className={`p-2 rounded-lg transition-all duration-300 ${
              value === "male" ? "bg-[#f59e0b]/20 dark:bg-[#f59e0b]/15" : "bg-base-200 dark:bg-base-300/20 group-hover:bg-[#f59e0b]/10"
            }`}
          >
            <UserIcon
              className={`w-5 h-5 transition-colors duration-300 ${
                value === "male" ? "text-[#f59e0b]" : "text-base-content/60 group-hover:text-[#f59e0b]/70"
              }`}
            />
          </div>
          <span
            className={`font-semibold transition-colors duration-300 ${
              value === "male" ? "text-[#f59e0b]" : "text-base-content/70 dark:text-base-content/60"
            }`}
          >
            {t("tools.calorie-calculator.male")}
          </span>
        </button>

        <button
          className={`group flex items-center justify-center gap-2 sm:gap-3 py-3 sm:py-4 px-3 sm:px-4 rounded-2xl border-2 transition-all duration-300 touch-manipulation ${
            value === "female"
              ? "border-[#f59e0b] bg-gradient-to-br from-[#f59e0b]/20 to-[#F44336]/10 text-[#f59e0b] dark:from-[#f59e0b]/15 dark:to-[#F44336]/5 scale-[1.02]"
              : "border-base-content/15 dark:border-base-content/10 hover:border-[#f59e0b]/50 bg-base-100 dark:bg-base-200/30 hover:bg-base-200/50 active:bg-base-200/70"
          }`}
          onClick={() => onChange("female")}
        >
          <div
            className={`p-2 rounded-lg transition-all duration-300 ${
              value === "female" ? "bg-[#f59e0b]/20 dark:bg-[#f59e0b]/15" : "bg-base-200 dark:bg-base-300/20 group-hover:bg-[#f59e0b]/10"
            }`}
          >
            <UsersIcon
              className={`w-5 h-5 transition-colors duration-300 ${
                value === "female" ? "text-[#f59e0b]" : "text-base-content/60 group-hover:text-[#f59e0b]/70"
              }`}
            />
          </div>
          <span
            className={`font-semibold transition-colors duration-300 ${
              value === "female" ? "text-[#f59e0b]" : "text-base-content/70 dark:text-base-content/60"
            }`}
          >
            {t("tools.calorie-calculator.female")}
          </span>
        </button>
      </div>
    </div>
  );
}
