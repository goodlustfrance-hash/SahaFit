import { Metadata } from "next";
import { getI18n } from "locales/server";

import { RunHistoryScreen } from "@/features/running/ui/history/run-history-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  // Private page: runs are never indexed
  return { title: t("running_history.title"), description: t("running_history.meta_description"), robots: { index: false, follow: false } };
}

export default function RunHistoryPage() {
  return <RunHistoryScreen />;
}
