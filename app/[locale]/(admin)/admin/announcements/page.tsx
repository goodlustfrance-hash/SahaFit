import { redirect } from "next/navigation";
import { Prisma, UserRole } from "@prisma/client";

import type { Metadata } from "next";
import type { DeliveryProgress } from "@/features/announcements/server/deliver-announcement.server";

import { AdminAnnouncements } from "@/features/announcements/ui/admin-announcements";
import { hasUnfinishedDelivery } from "@/features/announcements/ui/admin-announcement-view";
import { deliveryProgress } from "@/features/announcements/server/deliver-announcement.server";
import { listAnnouncementsForAdmin } from "@/features/announcements/server/announcements.server";
import { announcementAudience } from "@/features/announcements/actions/announcement-audience.server";
import { serverRequiredUser } from "@/entities/user/model/get-server-session-user";

export const metadata: Metadata = { title: "Annonces", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
/** The actions of this page run within this limit: "Traduire" asks the AI for up to 50 s, each part of a sending about 40 s */
export const maxDuration = 60;

async function loadPage() {
  const [announcements, audience] = await Promise.all([listAnnouncementsForAdmin(), announcementAudience()]);
  // Only the sendings still going on: where they stand (the e-mail waiting for a server, for instance)
  const unfinished = await Promise.all(
    announcements.filter(hasUnfinishedDelivery).map((announcement) => deliveryProgress(announcement.id)),
  );
  const progress: Record<string, DeliveryProgress> = {};
  for (const item of unfinished) if (item) progress[item.id] = item;
  return { announcements, audience, progress };
}

/** Admin → Annonces: the SahaFit team's news to every member, in the bell, by notification and by e-mail. */
export default async function AdminAnnouncementsPage() {
  // The layout checks it too, but a page must not count on its layout to protect what it reads
  const admin = await serverRequiredUser();
  if (admin.role !== UserRole.admin) redirect("/");

  let data: Awaited<ReturnType<typeof loadPage>> | null = null;
  let problem: "schema" | "database" | null = null;
  try {
    data = await loadPage();
  } catch (error) {
    // P2021 / P2022: deployed before `node scripts/migrate-neon.mjs` (no table, or no opt-in column yet)
    const missing = error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2021" || error.code === "P2022");
    problem = missing ? "schema" : "database";
    if (!missing) console.error("[admin/announcements] not read", error instanceof Error ? error.message : error);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Annonces</h1>
        <p className="text-sm text-base-content/70">
          Nouveautés, news et événements pour tous les membres. Écris en français, traduis, puis publie : l&apos;annonce s&apos;affiche dans
          la cloche, dans la langue de chacun, et part si tu veux en notification et par e-mail (seulement aux membres abonnés aux
          nouveautés).
        </p>
      </div>
      {problem || !data ? (
        <p
          className="rounded-2xl border border-amber-400/60 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100"
          role="alert"
        >
          {problem === "schema" ? (
            <>
              La base de données n&apos;a pas encore les annonces : lance <code>node scripts/migrate-neon.mjs</code> dans le dossier du
              projet, puis recharge cette page.
            </>
          ) : (
            "La base de données n'a pas répondu. Recharge la page dans un instant."
          )}
        </p>
      ) : (
        <AdminAnnouncements announcements={data.announcements} audience={data.audience} progress={data.progress} />
      )}
    </div>
  );
}
