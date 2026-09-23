import { Metadata } from "next";
import { getI18n } from "locales/server";

import { RunDetailScreen } from "@/features/running/ui/summary/run-detail-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  // Private page: runs are never indexed
  return { title: t("running_history.detail.meta_title"), robots: { index: false, follow: false } };
}

interface RunDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Summary of one run. "?new=1" is set by the run screen right after the finish. */
export default async function RunDetailPage({ params, searchParams }: RunDetailPageProps) {
  const { id } = await params;
  const query = await searchParams;
  return (
    <main className="mx-auto w-full max-w-2xl px-3 pb-8 pt-2 sm:px-6">
      <RunDetailScreen id={id} isNew={query.new === "1"} />
    </main>
  );
}
