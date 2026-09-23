import { Metadata } from "next";
import { getI18n } from "locales/server";

import { RunningScreen } from "@/features/running/ui/running-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  return { title: t("running.meta_title"), description: t("running.meta_description") };
}

/** GPS run: setup, recovery of an unfinished run, or the live screen (client side, driven by the run tracker). */
export default function RunningPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-3 pb-4 pt-3 sm:px-6">
      <RunningScreen />
    </main>
  );
}
