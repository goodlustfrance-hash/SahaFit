import { redirect } from "next/navigation";
import Link from "next/link";
import { UserRole } from "@prisma/client";

import { isMediaStorageConfigured } from "@/features/admin/media/lib/media-storage";
import { ExerciseMediaForm } from "@/features/admin/exercises/ui/exercise-media-form";
import {
  ADMIN_MEDIA_FILTERS,
  ADMIN_MEDIA_FILTER_LABELS,
  adminExercisesHref,
  adminExercisesSummary,
  normalizeQuery,
  parseMediaFilter,
} from "@/features/admin/exercises/model/media-filter";
import { searchExercisesForAdmin } from "@/features/admin/exercises/lib/search-exercises-for-admin";
import { serverRequiredUser } from "@/entities/user/model/get-server-session-user";

interface AdminExercisesPageProps {
  searchParams: Promise<{ q?: string | string[]; media?: string | string[] }>;
}

export default async function AdminExercisesPage({ searchParams }: AdminExercisesPageProps) {
  const user = await serverRequiredUser();
  if (user.role !== UserRole.admin) redirect("/");

  const params = await searchParams;
  const q = normalizeQuery(params.q);
  const filter = parseMediaFilter(params.media);
  const { exercises, total } = await searchExercisesForAdmin(q, filter);
  const storageConfigured = isMediaStorageConfigured();

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Exercices : vidéos et GIF</h1>
        <p className="mt-1 text-base-content/70">
          Importe une vidéo ou une photo depuis ton téléphone ou ton ordinateur, ou colle un lien YouTube (ou un fichier .mp4) et un
          lien direct vers un GIF ou une photo. Le résultat apparaît aussitôt dans la fiche de l&apos;exercice, dans les séances et dans
          les programmes.
        </p>
      </div>

      <div className="space-y-3">
        <form className="flex min-w-0 flex-wrap gap-2" method="get">
          {filter !== "all" && <input name="media" type="hidden" value={filter} />}
          <input
            className="input input-bordered min-w-0 flex-1 basis-48 sm:max-w-md"
            defaultValue={q}
            name="q"
            placeholder="Rechercher un exercice (jab, teep, squat…)"
            type="search"
          />
          <button className="btn btn-primary" type="submit">
            Rechercher
          </button>
        </form>
        <nav aria-label="Filtrer par média" className="flex flex-wrap gap-2">
          {ADMIN_MEDIA_FILTERS.map((option) => (
            <Link
              aria-current={option === filter ? "page" : undefined}
              className={`btn btn-sm rounded-full ${option === filter ? "btn-primary" : "btn-outline"}`}
              href={adminExercisesHref(q, option)}
              key={option}
            >
              {ADMIN_MEDIA_FILTER_LABELS[option]}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-base-content/60">{adminExercisesSummary(q, filter, total, exercises.length)}</p>
      </div>

      <div className="space-y-4">
        {exercises.map((exercise) => (
          <ExerciseMediaForm exercise={exercise} key={exercise.id} storageConfigured={storageConfigured} />
        ))}
      </div>
    </div>
  );
}
