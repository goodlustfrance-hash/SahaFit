import Image from "next/image";
import { Metadata } from "next";
import { getI18n } from "locales/server";

import { FridgeChef } from "@/features/fridge/ui/fridge-chef";
import { getFridgeAllowance } from "@/features/fridge/server/fridge-quota.server";
import { hasFridgeConsent } from "@/features/fridge/server/fridge-consent.server";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  return { title: t("fridge.meta_title"), description: t("fridge.meta_description") };
}

/** The Chef IA (formerly "Mon frigo"): photos of the ingredients → dishes and a day menu with calories (see FridgeChef). */
export default async function FridgePage() {
  const t = await getI18n();
  const user = await serverAuth();
  // Unknown (database not migrated yet, or down): the page still shows, the API answers when a photo is sent.
  const allowance = user ? await getFridgeAllowance(user.id).catch(() => null) : null;
  // Unknown counts as not given: the card is shown, and accepting it records the agreement
  const consented = user ? await hasFridgeConsent(user.id).catch(() => false) : false;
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
      <FridgeChef initialAllowance={allowance} initialConsented={consented} />
    </main>
  );
}
