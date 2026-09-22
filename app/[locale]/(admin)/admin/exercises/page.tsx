import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";

import { ExerciseMediaForm } from "@/features/admin/exercises/ui/exercise-media-form";
import { searchExercisesForAdmin } from "@/features/admin/exercises/actions/exercise-media.action";
import { serverRequiredUser } from "@/entities/user/model/get-server-session-user";

interface AdminExercisesPageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function AdminExercisesPage({ searchParams }: AdminExercisesPageProps) {
  const user = await serverRequiredUser();
  if (user.role !== UserRole.admin) redirect("/");

  const { q = "" } = await searchParams;
  const exercises = await searchExercisesForAdmin(q);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Exercices : vidéos et GIF</h1>
        <p className="mt-1 text-base-content/70">
          Collez un lien YouTube (ou un fichier .mp4) et un lien direct vers un GIF ou une photo. Le résultat apparaît aussitôt dans la
          fiche de l&apos;exercice, dans les séances et dans les programmes.
        </p>
      </div>

      <form className="flex gap-2" method="get">
        <input className="input input-bordered w-full max-w-md" defaultValue={q} name="q" placeholder="Rechercher un exercice (jab, teep, squat…)" type="search" />
        <button className="btn btn-primary" type="submit">
          Rechercher
        </button>
      </form>
      <p className="text-sm text-base-content/60">
        {q ? `${exercises.length} résultat(s) pour « ${q} »` : `Sans recherche : les ${exercises.length} exercices SahaFit (techniques de combat, sac, shadow).`}
      </p>

      <div className="space-y-4">
        {exercises.map((exercise) => (
          <ExerciseMediaForm exercise={exercise} key={exercise.id} />
        ))}
      </div>
    </div>
  );
}
