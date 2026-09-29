"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, RefreshCw, Wand2 } from "lucide-react";

import { resyncSubscriptionsAction, setupStripeCatalogAction } from "../server/admin-billing.action";

type Notice = { tone: "ok" | "error"; text: string } | null;

/** Buttons of the admin "Paiements" page: create the Stripe catalogue, copy the subscriptions again. */
export function AdminBillingActions({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [running, setRunning] = useState<"setup" | "resync" | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [, startTransition] = useTransition();

  const setup = async () => {
    setRunning("setup");
    setNotice(null);
    const result = await setupStripeCatalogAction().catch(() => undefined);
    if (result?.data) {
      const created = result.data.created;
      setNotice({ tone: "ok", text: created.length ? `Créé ou mis à jour : ${created.join(", ")}.` : "Le catalogue Stripe était déjà à jour." });
      startTransition(() => router.refresh());
    } else setNotice({ tone: "error", text: result?.serverError ?? "Stripe a refusé l'opération. Vérifie la clé secrète." });
    setRunning(null);
  };

  const resync = async () => {
    setRunning("resync");
    setNotice(null);
    const result = await resyncSubscriptionsAction().catch(() => undefined);
    if (result?.data) {
      const { subscriptions, customers, forgotten } = result.data;
      const cleaned = forgotten ? ` ${forgotten} client(s) inconnu(s) de cette clé Stripe (achats de test) retiré(s).` : "";
      setNotice({ tone: "ok", text: `${subscriptions} abonnement(s) recopié(s) pour ${customers} client(s).${cleaned}` });
      startTransition(() => router.refresh());
    } else setNotice({ tone: "error", text: result?.serverError ?? "La synchronisation a échoué." });
    setRunning(null);
  };

  const button =
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button className={`${button} bg-gradient-to-r from-amber-400 to-orange-500 text-amber-950`} disabled={disabled || running !== null} onClick={setup} type="button">
          {running === "setup" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <Wand2 aria-hidden className="h-4 w-4" />}
          Créer / mettre à jour le catalogue Stripe
        </button>
        <button className={`${button} border border-base-300`} disabled={disabled || running !== null} onClick={resync} type="button">
          {running === "resync" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <RefreshCw aria-hidden className="h-4 w-4" />}
          Resynchroniser les abonnements
        </button>
      </div>
      {notice && (
        <p className={notice.tone === "ok" ? "text-sm font-semibold text-emerald-700 dark:text-emerald-400" : "text-sm font-semibold text-red-600 dark:text-red-400"} role="status">
          {notice.text}
        </p>
      )}
    </div>
  );
}
