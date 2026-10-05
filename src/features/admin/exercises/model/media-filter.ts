/**
 * Filters of the admin exercise media page (/admin/exercises?q=…&media=no-video): which exercises to list and the
 * links of the filter chips. Pure module (Prisma types only): tested with vitest.
 */
import type { Prisma } from "@prisma/client";

export const ADMIN_MEDIA_FILTERS = ["all", "no-video", "no-image"] as const;
export type AdminMediaFilter = (typeof ADMIN_MEDIA_FILTERS)[number];

export const ADMIN_MEDIA_FILTER_LABELS: Record<AdminMediaFilter, string> = {
  all: "Tous",
  "no-video": "Sans vidéo",
  "no-image": "Sans photo",
};

/** Exercises shown at most; the count above the list says how many match in all. */
export const ADMIN_EXERCISES_TAKE = 60;

const MAX_QUERY_LENGTH = 100;

/** First value of a search param (Next gives an array when the key is repeated). */
export function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function parseMediaFilter(value: string | string[] | undefined): AdminMediaFilter {
  const raw = firstParam(value);
  return (ADMIN_MEDIA_FILTERS as readonly string[]).includes(raw) ? (raw as AdminMediaFilter) : "all";
}

export function normalizeQuery(value: string | string[] | undefined): string {
  return firstParam(value).trim().slice(0, MAX_QUERY_LENGTH);
}

// "" counts as missing too, whatever wrote it (import scripts, manual edits)
const WITHOUT_VIDEO: Prisma.ExerciseWhereInput = { OR: [{ fullVideoUrl: null }, { fullVideoUrl: "" }] };
const WITHOUT_IMAGE: Prisma.ExerciseWhereInput = { OR: [{ fullVideoImageUrl: null }, { fullVideoImageUrl: "" }] };

/**
 * Text search over the whole catalog; without text, the SahaFit exercises (slug "sf-…": combat techniques, bag, shadow),
 * as before. The media filter narrows either list.
 */
export function adminExercisesWhere(query: string, filter: AdminMediaFilter): Prisma.ExerciseWhereInput {
  // The SahaFit library only: a coach's own exercises are managed in their programs
  const scope: Prisma.ExerciseWhereInput = query
    ? {
        isCustom: false,
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { nameEn: { contains: query, mode: "insensitive" } },
          { slugEn: { contains: query, mode: "insensitive" } },
        ],
      }
    : { isCustom: false, slugEn: { startsWith: "sf-" } };
  if (filter === "no-video") return { AND: [scope, WITHOUT_VIDEO] };
  if (filter === "no-image") return { AND: [scope, WITHOUT_IMAGE] };
  return scope;
}

/** Link of the page for a search and a filter (defaults left out of the URL). */
export function adminExercisesHref(query: string, filter: AdminMediaFilter): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (filter !== "all") params.set("media", filter);
  const search = params.toString();
  return search ? `/admin/exercises?${search}` : "/admin/exercises";
}

/** Line above the list: how many exercises match, in which scope, and how many are shown. */
export function adminExercisesSummary(query: string, filter: AdminMediaFilter, total: number, shown: number): string {
  const what = filter === "all" ? "" : ` ${ADMIN_MEDIA_FILTER_LABELS[filter].toLowerCase()}`;
  const scope = query ? `pour « ${query} »` : "parmi les exercices SahaFit (techniques de combat, sac, shadow)";
  const count = `${total} exercice${total > 1 ? "s" : ""}${what} ${scope}`;
  return shown < total ? `${count} : les ${shown} premiers sont affichés, affine la recherche pour voir les autres.` : `${count}.`;
}
