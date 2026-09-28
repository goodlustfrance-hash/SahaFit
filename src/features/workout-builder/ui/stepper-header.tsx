"use client";

import { Check, Dumbbell, ListChecks, PersonStanding } from "lucide-react";
import { useI18n } from "locales/client";

import { StepperStepProps } from "../types";

import type { LucideIcon } from "lucide-react";

import { cn } from "@/shared/lib/utils";

interface StepperHeaderProps {
  steps: StepperStepProps[];
  currentStep: number;
  onStepClick?: (stepNumber: number) => void;
}

/** Equipment, muscles, exercises */
const STEP_ICONS: Record<number, LucideIcon> = { 1: Dumbbell, 2: PersonStanding, 3: ListChecks };

/**
 * The builder's title and its three steps as one row on every screen: the current step in gold, the steps done with a
 * check (a tap goes back to them), a gold line joining what is done. The current step's hint is under the row.
 */
export function StepperHeader({ steps, currentStep, onStepClick }: StepperHeaderProps) {
  const t = useI18n();
  const active = steps.find((step) => step.stepNumber === currentStep);

  return (
    <div className="w-full px-2 pb-5 pt-4 sm:px-6 sm:pt-6">
      <div className="mb-5 text-center">
        <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-amber-600 dark:text-amber-400">SahaFit</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl dark:text-white">{t("home.services.builder.title")}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t("home.services.builder.text")}</p>
      </div>

      <ol className="mx-auto flex max-w-xl items-start">
        {steps.map((step, index) => {
          const Icon = STEP_ICONS[step.stepNumber] ?? Dumbbell;
          const reached = step.stepNumber <= currentStep;
          const canClick = step.stepNumber < currentStep && Boolean(onStepClick);
          return (
            <li className="relative flex flex-1 flex-col items-center text-center" key={step.stepNumber}>
              {/* Line from the previous step, gold once this step is reached; the tiles are opaque so it stops at their edges */}
              {index > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute -start-1/2 top-6 h-1 w-full -translate-y-1/2 rounded-full transition-colors duration-300",
                    reached ? "bg-gradient-to-r from-amber-400 to-orange-500 rtl:bg-gradient-to-l" : "bg-slate-200 dark:bg-white/10",
                  )}
                />
              )}
              <button
                aria-current={step.isActive ? "step" : undefined}
                aria-label={`${step.stepNumber}. ${step.title}`}
                className={cn(
                  "relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl transition duration-200",
                  step.isActive && "bg-gradient-to-br from-amber-300 to-orange-500 text-amber-950 shadow-lg shadow-amber-500/30 ring-4 ring-amber-400/20",
                  step.isCompleted &&
                    "bg-amber-100 text-amber-700 ring-1 ring-amber-300 hover:bg-amber-200 dark:bg-[#2b2113] dark:text-amber-300 dark:ring-amber-400/40 dark:hover:bg-[#3a2c15]",
                  !step.isActive && !step.isCompleted && "bg-slate-100 text-slate-400 ring-1 ring-slate-200 dark:bg-[#1f1d1b] dark:text-slate-500 dark:ring-white/10",
                  canClick ? "cursor-pointer" : "cursor-default",
                )}
                disabled={!canClick}
                onClick={() => canClick && onStepClick?.(step.stepNumber)}
                type="button"
              >
                {step.isCompleted ? <Check aria-hidden className="h-5 w-5" strokeWidth={3} /> : <Icon aria-hidden className="h-5 w-5" />}
              </button>
              <span
                className={cn(
                  "mt-2 text-xs font-bold sm:text-sm",
                  step.isActive ? "text-amber-700 dark:text-amber-300" : reached ? "text-slate-700 dark:text-slate-200" : "text-slate-400 dark:text-slate-500",
                )}
              >
                {step.title}
              </span>
              <span className="mt-0.5 hidden text-xs text-slate-500 sm:block dark:text-slate-400">{step.description}</span>
            </li>
          );
        })}
      </ol>

      {active && <p className="mt-3 text-center text-sm text-slate-600 sm:hidden dark:text-slate-300">{active.description}</p>}
    </div>
  );
}
