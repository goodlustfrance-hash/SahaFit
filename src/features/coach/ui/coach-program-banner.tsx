import Link from "next/link";
import { ChevronRight, Dumbbell } from "lucide-react";
import { getI18n } from "locales/server";

import type { Locale } from "locales/types";

import { getProgramSlug, getProgramTitle } from "@/features/programs/lib/translations-mapper";
import { getReceivedPrograms } from "@/features/coach/model/get-received-programs";

/**
 * For a coach's client: the latest program their coach sent them, with the way to it. Shown where a new client lands
 * after signing up (the training profile), so they find it without looking.
 */
export async function CoachProgramBanner({ userId, locale }: { userId: string; locale: Locale }) {
  const [program] = await getReceivedPrograms(userId);
  if (!program) return null;
  const t = await getI18n();

  return (
    <Link
      className="group mb-6 flex items-center gap-3 rounded-2xl border border-amber-400/50 bg-gradient-to-br from-amber-50 to-orange-50 p-4 text-amber-950 !no-underline shadow-sm dark:from-amber-500/10 dark:to-orange-500/10 dark:text-amber-100"
      href={`/${locale}/programs/${getProgramSlug(program, locale)}`}
    >
      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-amber-400 text-amber-950">
        <Dumbbell aria-hidden className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-relaxed">
          {t("coach_tools.coach_program_banner", { name: program.coachName ?? "", title: getProgramTitle(program, locale) })}
        </span>
        <span className="mt-1 block font-bold">{t("coach_tools.open_coach_program")}</span>
      </span>
      <ChevronRight aria-hidden className="h-5 w-5 flex-none transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
    </Link>
  );
}
