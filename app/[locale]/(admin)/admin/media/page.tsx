import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";

import type { Metadata } from "next";

import { MediaStorageSetup } from "@/features/admin/media/ui/media-storage-setup";
import { MediaLibrary } from "@/features/admin/media/ui/media-library";
import { exercisesUsingMedia } from "@/features/admin/media/lib/media-usage";
import { isMediaStorageConfigured, listStoredMedia } from "@/features/admin/media/lib/media-storage";
import { serverRequiredUser } from "@/entities/user/model/get-server-session-user";

export const metadata: Metadata = { title: "Médiathèque", robots: { index: false, follow: false } };

async function loadLibrary() {
  try {
    const { items, truncated } = await listStoredMedia();
    const usage = await exercisesUsingMedia(items.map((item) => item.url));
    return { ok: true as const, items: items.map((item) => ({ ...item, usedBy: usage[item.url] ?? [] })), truncated };
  } catch (error) {
    // Wrong or revoked token, deleted store, Blob outage: the page says so instead of crashing
    console.error("Media library: listing failed", error);
    return { ok: false as const };
  }
}

export default async function AdminMediaPage() {
  const user = await serverRequiredUser();
  if (user.role !== UserRole.admin) redirect("/");

  const configured = isMediaStorageConfigured();
  const library = configured ? await loadLibrary() : null;

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Médiathèque</h1>
        <p className="mt-1 text-base-content/70">
          Tes photos, GIF et vidéos, hébergés sur Vercel Blob. Importe-les depuis ton téléphone ou ton ordinateur, puis copie le
          lien là où tu en as besoin. Pour un exercice, les boutons « Importer » de la page Exercices font tout en une fois.
        </p>
      </div>

      {!configured && <MediaStorageSetup />}
      {library && !library.ok && (
        <div className="space-y-4">
          <p className="rounded-xl border border-error/40 bg-error/5 p-4 text-sm text-error" role="alert">
            Impossible de lire le stockage : le jeton BLOB_READ_WRITE_TOKEN est peut-être invalide ou révoqué, ou le stockage Blob a été
            supprimé. Vérifie-le dans Vercel (étapes ci-dessous), puis recharge la page.
          </p>
          <MediaStorageSetup title="Configuration du stockage Vercel Blob" />
        </div>
      )}
      {library?.ok && <MediaLibrary items={library.items} truncated={library.truncated} />}
    </div>
  );
}
