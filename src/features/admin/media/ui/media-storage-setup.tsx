import { HardDriveUpload } from "lucide-react";

interface MediaStorageSetupProps {
  title?: string;
}

/** Shown instead of the library while BLOB_READ_WRITE_TOKEN is missing (or unusable): the steps to switch file storage on. */
export function MediaStorageSetup({ title = "Le stockage des fichiers n'est pas encore activé" }: MediaStorageSetupProps) {
  return (
    <section className="card min-w-0 border border-warning/40 bg-warning/5 p-4 sm:p-6">
      <div className="flex min-w-0 items-start gap-3">
        <HardDriveUpload aria-hidden className="mt-0.5 h-6 w-6 flex-none text-warning" />
        <div className="min-w-0 space-y-4">
          <div>
            <h2 className="text-lg font-bold">{title}</h2>
            <p className="mt-1 text-sm text-base-content/70">
              Les vidéos et photos importées sont hébergées sur Vercel Blob. Tant qu&apos;il n&apos;est pas relié au site, les boutons
              « Importer » restent désactivés ; les liens collés (YouTube, .mp4, GIF) fonctionnent toujours.
            </p>
          </div>

          <div>
            <h3 className="font-semibold">Sur Vercel (une seule fois, environ 2 minutes)</h3>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm">
              <li>
                Ouvre <strong>vercel.com</strong>, puis le projet du site SahaFit.
              </li>
              <li>
                Onglet <strong>Storage</strong> → <strong>Create Database</strong> → choisis <strong>Blob</strong>.
              </li>
              <li>
                Donne-lui un nom (par exemple <code className="break-all">sahafit-media</code>) ; si l&apos;accès est demandé, choisis{" "}
                <strong>Public</strong> (les vidéos doivent être visibles par tous les utilisateurs), puis <strong>Create</strong>.
              </li>
              <li>
                Relie-le au projet (<strong>Connect Project</strong>, environnements Production et Preview). Vercel ajoute alors
                automatiquement la variable <code className="break-all">BLOB_READ_WRITE_TOKEN</code> (vérifiable dans Settings →
                Environment Variables).
              </li>
              <li>
                <strong>Redéploie</strong> le site (Deployments → ⋯ sur le dernier déploiement → Redeploy) : la variable n&apos;est lue
                qu&apos;au déploiement. Cette page affiche ensuite la médiathèque.
              </li>
            </ol>
          </div>

          <div>
            <h3 className="font-semibold">En développement, sur ton ordinateur</h3>
            <p className="mt-1 text-sm">
              Dans Vercel → Storage → ton Blob, copie le jeton <code className="break-all">BLOB_READ_WRITE_TOKEN</code> et ajoute-le
              au fichier <code>.env.local</code> à la racine du projet :
            </p>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-base-200 p-3 text-xs">BLOB_READ_WRITE_TOKEN=vercel_blob_rw_…</pre>
            <p className="mt-2 text-sm">
              puis relance <code>pnpm dev</code>. Ce jeton donne un accès complet au stockage : ne le colle nulle part ailleurs (ni
              dans le code, ni dans un message, ni dans une capture d&apos;écran).
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
