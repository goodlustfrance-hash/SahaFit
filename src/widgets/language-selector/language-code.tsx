import { cn } from "@/shared/lib/utils";

/** Short language code shown instead of a flag (a flag stands for a country, not a language) */
export const LANGUAGE_CODES: Record<string, string> = {
  fr: "FR",
  en: "ENG",
  ar: "AR",
  es: "ES",
  pt: "PT",
  ru: "RU",
  "zh-CN": "CH",
};

export function LanguageCode({ locale, className }: { locale: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-[2.25rem] items-center justify-center rounded-md border border-amber-500/60 px-1.5 py-0.5 text-xs font-bold tracking-wide text-amber-600 dark:text-amber-400",
        className,
      )}
    >
      {LANGUAGE_CODES[locale] ?? locale.toUpperCase()}
    </span>
  );
}
