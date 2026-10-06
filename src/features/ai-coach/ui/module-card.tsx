import Link from "next/link";
import {
  ChefHat,
  Calculator,
  ChartColumn,
  ChevronRight,
  CirclePlay,
  Dumbbell,
  Flame,
  Footprints,
  HeartPulse,
  History,
  LayoutGrid,
  PersonStanding,
  Scale,
  Sparkles,
  Swords,
  Target,
  UserRound,
  WandSparkles,
  Weight,
  Zap,
} from "lucide-react";

import { isInternalHref } from "./chat-stream";

import type { LucideIcon } from "lucide-react";
import type { AiModuleId, AiModuleLink } from "../model/modules";

/** One icon per module the coach can open (same pictures as the home tiles and the bottom navigation where they exist). */
const MODULE_ICONS: Record<AiModuleId, LucideIcon> = {
  fridge: ChefHat,
  combat: Swords,
  bag_rounds: Target,
  pilates: PersonStanding,
  programs: LayoutGrid,
  program_generator: WandSparkles,
  workout_builder: Dumbbell,
  pilates_workout: Sparkles,
  hiit: Zap,
  videos: CirclePlay,
  running: Footprints,
  running_history: History,
  progress: ChartColumn,
  tools: Calculator,
  calorie_calculator: Flame,
  bmi_calculator: Scale,
  heart_rate_zones: HeartPulse,
  one_rep_max: Weight,
  profile: UserRound,
};

/** A SahaFit module proposed by the coach under its answer: one tap opens it. */
export function ModuleCard({ link }: { link: AiModuleLink }) {
  // Never a link outside the app, whatever arrives from the server
  if (!isInternalHref(link.href)) return null;
  const Icon = MODULE_ICONS[link.module] ?? Sparkles;
  return (
    <Link
      className="group flex min-h-12 min-w-0 items-center gap-3 rounded-2xl border border-amber-300/70 bg-white px-3 py-2 text-slate-900 !no-underline shadow-sm transition hover:border-amber-400 hover:bg-amber-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 active:scale-[0.99] dark:border-amber-400/30 dark:bg-white/5 dark:text-white dark:hover:bg-amber-500/10"
      href={link.href}
    >
      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-amber-950 shadow-sm">
        <Icon aria-hidden className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1 break-words text-sm font-bold leading-snug">{link.label}</span>
      <ChevronRight
        aria-hidden
        className="h-5 w-5 flex-none text-amber-600 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5 dark:text-amber-400"
      />
    </Link>
  );
}
