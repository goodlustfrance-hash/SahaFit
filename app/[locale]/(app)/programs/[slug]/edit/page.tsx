import { redirect, notFound } from "next/navigation";
import { Metadata } from "next";
import { getI18n } from "locales/server";
import { UserRole } from "@prisma/client";

import { prisma } from "@/shared/lib/prisma";
import { getAccess } from "@/features/billing/server/access.server";
import { ProgramBuilder } from "@/features/admin/programs/ui/program-builder";
import { getProgramById } from "@/features/admin/programs/actions/get-programs.action";
import { serverAuth } from "@/entities/user/model/get-server-session-user";
import { Link } from "@/components/ui/link";

export const metadata: Metadata = { robots: { index: false } };

interface ProgramOwnerEditPageProps {
  params: Promise<{ slug: string }>;
}

export default async function ProgramOwnerEditPage({ params }: ProgramOwnerEditPageProps) {
  const { slug } = await params;
  const t = await getI18n();
  const user = await serverAuth();

  const program = await prisma.program.findFirst({
    where: {
      OR: [{ slug }, { slugEn: slug }, { slugEs: slug }, { slugPt: slug }, { slugRu: slug }, { slugZhCn: slug }],
    },
    select: { id: true, ownerId: true },
  });

  if (!program) {
    notFound();
  }

  if (!user) {
    redirect(`/auth/signin?redirect=/programs/${slug}/edit`);
  }

  if (program.ownerId !== user.id && user.role !== UserRole.admin) {
    return (
      <main className="mx-auto w-full max-w-4xl px-3 py-6 sm:px-6">
        <div className="rounded-2xl border border-slate-200 p-6 text-center dark:border-slate-700">
          <p className="mb-4 text-slate-700 dark:text-slate-300">{t("program_editor.not_owner")}</p>
          <Link className="font-semibold text-amber-600 underline dark:text-amber-400" href={`/programs/${slug}`}>
            {t("program_editor.back_to_program")}
          </Link>
        </div>
      </main>
    );
  }

  const [fullProgram, access] = await Promise.all([getProgramById(program.id), getAccess(user.id)]);

  if (!fullProgram) {
    notFound();
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-3 py-6 sm:px-6">
      {/* The coach's own exercises and videos come with a coach plan */}
      <ProgramBuilder canCustomize={user.role === UserRole.admin || access.coachPlan !== null} mode="owner" program={fullProgram} />
    </main>
  );
}
