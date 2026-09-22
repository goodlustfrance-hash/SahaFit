import { Metadata } from "next";
import { getI18n } from "locales/server";

import { ShareAppPage } from "@/features/share-app/ui/share-app-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  return { title: t("share_app.title"), description: t("share_app.subtitle") };
}

export default function SharePage() {
  return <ShareAppPage />;
}
