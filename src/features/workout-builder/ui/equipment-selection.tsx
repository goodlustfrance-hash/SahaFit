"use client";
import { Check } from "lucide-react";
import { useI18n } from "locales/client";
import { ExerciseAttributeValueEnum } from "@prisma/client";

import { EQUIPMENT_CONFIG } from "../model/equipment-config";
import { PilatesChoice } from "./pilates-choice";
import { EquipmentIcon } from "./equipment-icons";

import type { PilatesLevel } from "@/features/pilates/model/pilates-moves";

import { getEquipmentTranslation } from "@/shared/lib/workout-session/equipments";
import { cn } from "@/shared/lib/utils";
import { useWorkoutFeedback } from "@/shared/hooks/use-workout-feedback";

interface EquipmentSelectionProps {
  onClearEquipment: VoidFunction;
  onToggleEquipment: (equipment: ExerciseAttributeValueEnum) => void;
  selectedEquipment: ExerciseAttributeValueEnum[];
  pilates: boolean;
  pilatesLevel: PilatesLevel;
  onTogglePilates: VoidFunction;
  onPilatesLevel: (level: PilatesLevel) => void;
}

interface EquipmentCardProps {
  equipment: (typeof EQUIPMENT_CONFIG)[0];
  isSelected: boolean;
  onToggle: () => void;
}

function EquipmentCard({ equipment, isSelected, onToggle }: EquipmentCardProps) {
  const t = useI18n();
  const { onTap } = useWorkoutFeedback();

  const translation = getEquipmentTranslation(equipment.value, t);

  return (
    <button
      aria-pressed={isSelected}
      className={cn(
        "group relative flex h-full min-h-[132px] w-full flex-col items-center justify-center gap-2.5 overflow-hidden rounded-3xl border p-3 text-center sm:min-h-[168px] sm:gap-3 sm:p-4",
        "bg-white shadow-sm transition duration-200 ease-out hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98]",
        "dark:bg-gradient-to-br dark:from-[#1f1a14] dark:to-[#121110] rtl:dark:bg-gradient-to-bl",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500",
        isSelected
          ? "border-amber-400 shadow-[0_18px_40px_-20px_rgba(245,158,11,0.75)] ring-2 ring-amber-400/50 dark:border-amber-400"
          : "border-slate-200 hover:border-amber-300 dark:border-white/10 dark:hover:border-amber-400/40",
      )}
      onClick={() => {
        onTap();
        onToggle();
      }}
      type="button"
    >
      {/* A soft gold light above the icon, stronger once chosen */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute -top-12 left-1/2 h-28 w-28 -translate-x-1/2 rounded-full blur-2xl transition-opacity",
          isSelected ? "bg-amber-400/30 opacity-100" : "bg-amber-500/15 opacity-0 group-hover:opacity-100 dark:opacity-60",
        )}
      />

      {isSelected && (
        <span className="absolute end-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow-md sm:end-3 sm:top-3">
          <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
        </span>
      )}

      <span
        className={cn(
          "relative flex h-16 w-16 items-center justify-center rounded-2xl transition duration-200 sm:h-20 sm:w-20",
          isSelected
            ? "bg-gradient-to-br from-amber-300 to-orange-500 text-amber-950 shadow-lg shadow-amber-500/30"
            : "bg-amber-50 text-amber-700 ring-1 ring-amber-200 group-hover:scale-105 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/25",
        )}
      >
        <EquipmentIcon className="h-11 w-11 sm:h-14 sm:w-14" value={equipment.value} />
      </span>

      <span
        className={cn(
          "relative text-[13px] font-bold leading-tight sm:text-base",
          isSelected ? "text-amber-700 dark:text-amber-300" : "text-slate-800 dark:text-slate-100",
        )}
      >
        {translation.label}
      </span>
    </button>
  );
}

export function EquipmentSelection({
  onToggleEquipment,
  selectedEquipment,
  pilates,
  pilatesLevel,
  onTogglePilates,
  onPilatesLevel,
}: EquipmentSelectionProps) {
  const t = useI18n();
  return (
    <div className="space-y-5">
      {/* Pilates on a mat, or a workout with equipment: choosing one leaves the other */}
      <PilatesChoice level={pilatesLevel} onLevel={onPilatesLevel} onToggle={onTogglePilates} selected={pilates} />

      <p className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.2em] text-slate-500 rtl:tracking-normal dark:text-slate-400">
        <span aria-hidden className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
        {t("pilates.builder.or_equipment")}
        <span aria-hidden className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
      </p>

      {/* 9 kinds of equipment: 3 × 3 on every screen */}
      <div className={cn("grid grid-cols-3 gap-2.5 transition-opacity sm:gap-4", pilates && "opacity-75 hover:opacity-100")}>
        {EQUIPMENT_CONFIG.map((equipment, index) => (
          <div
            className="animate-fade-in-up"
            key={equipment.value}
            style={{
              animationDelay: `${index * 50}ms`,
              animationFillMode: "both",
            }}
          >
            <EquipmentCard
              equipment={equipment}
              isSelected={selectedEquipment.includes(equipment.value)}
              onToggle={() => onToggleEquipment(equipment.value)}
            />
          </div>
        ))}
      </div>

      {/* <ActionBar onClearEquipment={onClearEquipment} selectedCount={selectedEquipment.length} /> */}
    </div>
  );
}
