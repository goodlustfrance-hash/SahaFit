import Image from "next/image";
import { Mail } from "lucide-react";
import { getI18n } from "locales/server";

import { sitePath } from "@/features/auth/lib/app-google-handoff";
import { Link } from "@/components/ui/link";

export default async function AuthVerifyRequestPage({ searchParams }: { searchParams: Promise<{ redirect?: string | string[] }> }) {
  const t = await getI18n();
  // Signing in from here still comes back to the page the visitor signed up from
  const { redirect } = await searchParams;
  const next = sitePath(typeof redirect === "string" ? redirect : null);

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
      <Image alt="SahaFit" className="mb-6 w-[50vw] max-w-[220px]" height={884} priority src="/sahafit-logo-splash.png" width={1024} />
      <div className="mb-4 rounded-full bg-amber-500/15 p-4">
        <Mail className="h-8 w-8 text-amber-500" />
      </div>
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t("verify_email")}</h1>
      <p className="mt-2 max-w-sm text-slate-600 dark:text-slate-300">{t("verify_email_subtitle")}</p>
      <Link className="mt-8 font-semibold text-amber-600 underline dark:text-amber-400" href={next ? `/auth/signin?${new URLSearchParams({ redirect: next })}` : "/auth/signin"}>
        {t("commons.login")}
      </Link>
    </main>
  );
}
