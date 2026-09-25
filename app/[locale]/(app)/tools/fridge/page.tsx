import Image from "next/image";
import { Metadata } from "next";
import { getI18n } from "locales/server";

import { FridgeChef } from "@/features/fridge/ui/fridge-chef";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  return { title: t("fridge.meta_title"), description: t("fridge.meta_description") };
}

/** "What's in my fridge": photos of the fridge → ingredients → dishes and a day menu with calories (see FridgeChef). */
export default async function FridgePage() {
  const t = await getI18n();
  return (
    <main className="mx-auto w-full max-w-2xl space-y-4 px-3 pb-8 pt-3 sm:px-6">
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#064e3b] via-[#065f46] to-[#b45309] p-5 text-white shadow-lg rtl:bg-gradient-to-bl sm:p-6">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-black leading-tight tracking-tight sm:text-3xl">{t("fridge.title")}</h1>
            <p className="mt-2 text-sm leading-relaxed text-white/90">{t("fridge.subtitle")}</p>
          </div>
          <Image
            alt=""
            className="h-20 w-20 flex-none drop-shadow-[0_8px_24px_rgba(16,185,129,0.45)] motion-safe:animate-float sm:h-24 sm:w-24"
            height={96}
            priority
            src="/images/emojis/SahaFitChief.png"
            width={96}
          />
        </div>
      </header>
      <FridgeChef />
    </main>
  );
}
