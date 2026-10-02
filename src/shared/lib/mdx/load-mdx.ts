import path from "path";
import { readFile } from "fs/promises";

import { createElement } from "react";
import { compileMDX } from "next-mdx-remote/rsc";
import { rtlLocales } from "locales/types";

import { WorkoutLol } from "@/components/ui/workout-lol";

/** The language every page exists in: a locale without its own translation (ex: ar) shows this one. */
const FALLBACK_LOCALE = "en";

const isMissingFile = (error: unknown) => (error as NodeJS.ErrnoException | null)?.code === "ENOENT";

/**
 * Reads content/<slug>/<locale>.mdx, or the English file when that locale has no translation yet.
 * Also returns the locale of the file actually read, so the caller knows when the text is not in the page's language.
 */
export async function readLocalizedMdxSource(pageSlug: string, locale: string): Promise<{ source: string; locale: string }> {
  const read = (fileLocale: string) => readFile(path.join(process.cwd(), "content", pageSlug, `${fileLocale}.mdx`), "utf-8");
  try {
    return { source: await read(locale), locale };
  } catch (error) {
    // Only a missing translation falls back: other errors (permissions...) and a page without English still throw
    if (locale === FALLBACK_LOCALE || !isMissingFile(error)) throw error;
    return { source: await read(FALLBACK_LOCALE), locale: FALLBACK_LOCALE };
  }
}

export async function getLocalizedMdx(
  pageSlug: string, // ex: "privacy-policy"
  locale: string, // ex: "fr" or "en"
) {
  const { source, locale: sourceLocale } = await readLocalizedMdxSource(pageSlug, locale);

  const { content } = await compileMDX({
    source,
    options: {
      parseFrontmatter: true,
    },
    components: {
      WorkoutLol,
    },
  });

  if (sourceLocale === locale) return content;
  // Fallback text inside a page of another language (ex: English in the rtl Arabic page): keep its own direction
  // (bullets, final punctuation) and let screen readers use the right voice
  return createElement("div", { lang: sourceLocale, dir: rtlLocales.includes(sourceLocale) ? "rtl" : "ltr" }, content);
}
