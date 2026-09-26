import { Lock } from "lucide-react";
import { getI18n } from "locales/server";

/** On the sign-up and sign-in pages, when a visitor was sent there from a members-only page (?from=members). */
export async function MembersOnlyNotice({ from }: { from?: string | string[] }) {
  if (from !== "members") return null;
  const t = await getI18n();
  return (
    <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-400/50 bg-amber-50 p-4 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100" role="status">
      <Lock aria-hidden className="mt-0.5 h-5 w-5 flex-none text-amber-600 dark:text-amber-300" />
      <div>
        <p className="font-bold">{t("access.members_title")}</p>
        <p className="mt-1 text-sm leading-relaxed">{t("access.members_text")}</p>
      </div>
    </div>
  );
}
