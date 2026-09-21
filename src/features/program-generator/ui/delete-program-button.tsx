"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useI18n } from "locales/client";

import { deleteOwnProgramAction } from "../model/generate-program.action";

export function DeleteProgramButton({ programId }: { programId: string }) {
  const t = useI18n();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const handleDelete = async () => {
    if (!window.confirm(t("program_generator.delete_confirm"))) return;
    setPending(true);
    await deleteOwnProgramAction({ programId }).catch(() => null);
    setPending(false);
    router.refresh();
  };

  return (
    <button
      className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:text-red-600 disabled:opacity-50 dark:text-slate-400"
      disabled={pending}
      onClick={handleDelete}
      type="button"
    >
      <Trash2 className="h-3.5 w-3.5" />
      {t("program_generator.delete")}
    </button>
  );
}
